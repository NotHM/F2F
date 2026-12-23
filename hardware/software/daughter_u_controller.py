#!/usr/bin/env python3
"""
F2F 1:12 Daughter-U Demonstrator - Safe Hardware Controller & Dry-Run Verification Suite
========================================================================================
Implements hardware-skill-codesign Section 6.2 / 6.5 controller safety architecture:
  1. Actuator variant auto-detect against hardware/parts_manifest.json (MG90S/SG92R/MG90D + T200/2212).
  2. Mixed-voltage bus refusal (hard-aborts if a 12V micro-servo lookalike shares the 5V servo rail).
  3. Staggered torque-on boot sequence (150 ms per servo to avoid simultaneous 3.0A inrush stall).
  4. Hard ROM angle clamps matching src/cad/specs.ts:
       - Dorsal Bay Gullwing Door (duTop):    0.0 .. +82.0 deg
       - Ventral Drop Bay Door (duBottom):    0.0 .. +78.0 deg
       - X-Stern Dive Planes (Port & Stbd): -30.0 .. +30.0 deg
       - Main Thruster (tank mode cap):     -50.0 .. +50.0 % (<= 8.0 A)
  5. Kinematic anti-collision interlocks matching src/cad/antiCollision.ts:
       - Refuses thruster > 25% while Ventral Drop Bay is open (> 2 deg) OR while hoisted/docked in Mother.
       - Refuses opening Dorsal/Ventral bays while hoisted inside Mother's ventral moonpool.
       - Enforces Mother pocket-door >= 85% open before Daughter-U release.
  6. Slew-rate limiting & telemetry abort thresholds (Tmax < 55.0 C, Vin_min >= 11.2 V, Isum_max <= 10.5 A).
  7. Safe neutral teardown (zero thrust, neutral dive planes, sleep PWM).

Run with:
  python3 hardware/software/daughter_u_controller.py --dry-run
"""

from __future__ import annotations

import argparse
import json
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any


SOFTWARE_DIR = Path(__file__).resolve().parent
HARDWARE_DIR = SOFTWARE_DIR.parent
DEFAULT_MANIFEST = HARDWARE_DIR / "parts_manifest.json"


class SafetyAbortError(RuntimeError):
    """Raised when a hardware safety limit or bus-compatibility gate trips."""


class MixedVoltageBusError(SafetyAbortError):
    """Raised when incompatible voltage-class actuators share a power bus."""


@dataclass(frozen=True)
class SafetyLimits:
    tmax_abort_c: float = 55.0
    tmax_warn_c: float = 48.0
    vin_min_abort_v: float = 11.2
    isum_max_abort_a: float = 10.5
    vservo_min_abort_v: float = 4.0
    dorsal_bay_rom_deg: tuple[float, float] = (0.0, 82.0)
    ventral_bay_rom_deg: tuple[float, float] = (0.0, 78.0)
    dive_plane_rom_deg: tuple[float, float] = (-30.0, 30.0)
    thruster_tank_cap_pct: float = 50.0
    thruster_ventral_open_cap_pct: float = 25.0
    thruster_dorsal_open_cap_pct: float = 40.0
    bay_slew_deg_per_s: float = 60.0
    plane_slew_deg_per_s: float = 90.0
    thruster_slew_pct_per_s: float = 50.0
    stagger_boot_delay_ms: int = 150
    mother_pocket_door_min_open: float = 0.85


@dataclass
class DetectedActuator:
    channel: int
    role: str
    model: str
    bus_name: str
    rated_min_v: float
    rated_max_v: float
    bus_nominal_v: float
    stall_current_a: float
    compatible: bool = True


@dataclass
class DaughterUCommand:
    dorsal_bay_deg: float = 0.0
    ventral_bay_deg: float = 0.0
    dive_plane_port_deg: float = 0.0
    dive_plane_stbd_deg: float = 0.0
    thruster_pct: float = 0.0
    mother_hoisted: bool = False
    mother_pocket_door_open: float = 1.0  # 0.0 closed .. 1.0 open
    mother_release_daughter_u: float = 1.0  # 0.0 stowed/hoisted .. 1.0 clear in water


@dataclass
class TelemetrySample:
    vin_v: float = 12.8
    v_servo_v: float = 4.98
    isum_a: float = 1.4
    tmax_c: float = 28.5


@dataclass
class ActuatorState:
    dorsal_bay_deg: float = 0.0
    ventral_bay_deg: float = 0.0
    dive_plane_port_deg: float = 0.0
    dive_plane_stbd_deg: float = 0.0
    thruster_pct: float = 0.0
    torque_enabled_channels: list[int] = field(default_factory=list)
    esc_armed: bool = False
    aborted: bool = False
    abort_reason: str = ""


def clamp(val: float, lo: float, hi: float) -> tuple[float, bool]:
    if val < lo:
        return lo, True
    if val > hi:
        return hi, True
    return val, False


def slew_toward(current: float, target: float, max_delta: float) -> float:
    delta = target - current
    if abs(delta) <= max_delta:
        return target
    return current + (max_delta if delta > 0 else -max_delta)


class DaughterUController:
    """Deterministic safety-gated controller for the 1:12 Daughter-U benchtop/tank demonstrator."""

    def __init__(self, manifest: dict[str, Any], dry_run: bool = True) -> None:
        self.manifest = manifest
        self.demo = manifest["scale_1to12_daughter_u_demonstrator"]
        self.dry_run = dry_run

        thresh = self.demo["power_and_isolation"]["system_safety_thresholds"]
        self.limits = SafetyLimits(
            tmax_abort_c=float(thresh["tmax_abort_c"]),
            vin_min_abort_v=float(thresh["vin_min_abort_v"]),
            isum_max_abort_a=float(thresh["isum_max_abort_a"]),
            vservo_min_abort_v=float(thresh["servo_rail_min_v"]),
            thruster_tank_cap_pct=float(
                self.demo["components"]["main_thruster"]["primary"]["tank_mode_throttle_cap_pct"]
            ),
        )
        self.state = ActuatorState()
        self.detected_actuators: list[DetectedActuator] = []
        self.event_log: list[str] = []

    def _log(self, msg: str) -> None:
        self.event_log.append(msg)

    def auto_detect_and_verify_bus(self, bus_probe: list[DetectedActuator]) -> list[DetectedActuator]:
        """Auto-detect actuator variants and strictly refuse mixed-voltage or lookalike buses."""
        servo_rail_v = float(self.demo["power_rails"]["SERVO_5V"]["nominal_v"])
        batt_rail_v = float(self.demo["power_rails"]["BATT_12V8"]["nominal_v"])
        approved_servo_models = {"MG90S", "SG92R", "MG90D"}
        approved_thruster_models = {"T200", "2212_1000KV", "2830_ROV"}

        verified: list[DetectedActuator] = []
        for act in bus_probe:
            expected_bus_v = servo_rail_v if act.bus_name == "SERVO_5V" else batt_rail_v
            if not (act.rated_min_v <= expected_bus_v <= act.rated_max_v):
                act.compatible = False
                raise MixedVoltageBusError(
                    f"REFUSED MIXED-VOLTAGE BUS on CH{act.channel} ({act.role}): "
                    f"detected '{act.model}' rated {act.rated_min_v:.1f}-{act.rated_max_v:.1f}V "
                    f"on {act.bus_name} ({expected_bus_v:.1f}V nominal). "
                    f"Check Gate 0b actuator stickers immediately!"
                )
            if act.bus_name == "SERVO_5V" and act.model not in approved_servo_models:
                act.compatible = False
                raise MixedVoltageBusError(
                    f"REFUSED UNAPPROVED SERVO VARIANT '{act.model}' on CH{act.channel}; "
                    f"approved 5V models: {sorted(approved_servo_models)}"
                )
            if act.bus_name == "BATT_12V8" and act.model not in approved_thruster_models:
                act.compatible = False
                raise MixedVoltageBusError(
                    f"REFUSED UNAPPROVED THRUSTER VARIANT '{act.model}' on CH{act.channel}"
                )
            act.compatible = True
            verified.append(act)

        # Verify combined 5V rail simultaneous stall fits UBEC limit
        ubec_limit_a = float(self.demo["power_rails"]["SERVO_5V"]["continuous_limit_a"])
        total_servo_stall = sum(a.stall_current_a for a in verified if a.bus_name == "SERVO_5V")
        if total_servo_stall > ubec_limit_a:
            raise SafetyAbortError(
                f"Detected servo simultaneous stall {total_servo_stall:.2f}A exceeds UBEC limit {ubec_limit_a:.2f}A"
            )

        self.detected_actuators = verified
        self._log(
            f"Auto-detect OK: {len(verified)} actuators verified "
            f"(5V stall sum={total_servo_stall:.2f}A <= {ubec_limit_a:.1f}A UBEC)."
        )
        return verified

    def staggered_boot(self) -> list[dict[str, Any]]:
        """Stagger servo torque-on one channel at a time (150 ms) at mechanical neutral before ESC arm."""
        if not self.detected_actuators:
            raise SafetyAbortError("Cannot boot before auto_detect_and_verify_bus() succeeds.")

        timeline: list[dict[str, Any]] = []
        t_ms = 0
        self.state.torque_enabled_channels = []
        for act in self.detected_actuators:
            if act.bus_name == "SERVO_5V":
                self.state.torque_enabled_channels.append(act.channel)
                timeline.append(
                    {
                        "t_ms": t_ms,
                        "channel": act.channel,
                        "role": act.role,
                        "model": act.model,
                        "action": "TORQUE_ON_NEUTRAL_90DEG",
                        "peak_inrush_a": act.stall_current_a,
                    }
                )
                t_ms += self.limits.stagger_boot_delay_ms

        # Arm ESC last at 1500us neutral deadband
        self.state.esc_armed = True
        self.state.thruster_pct = 0.0
        timeline.append(
            {
                "t_ms": t_ms,
                "channel": 4,
                "role": "main_thruster",
                "model": next((a.model for a in self.detected_actuators if a.bus_name == "BATT_12V8"), "T200"),
                "action": "ESC_ARM_NEUTRAL_1500US",
                "peak_inrush_a": 0.30,
            }
        )
        self._log(f"Staggered boot complete in {t_ms} ms ({len(self.state.torque_enabled_channels)} servos + ESC armed).")
        return timeline

    def check_telemetry(self, sample: TelemetrySample) -> list[str]:
        """Enforce hard thermal, under-voltage, and over-current aborts."""
        warnings: list[str] = []
        if sample.tmax_c >= self.limits.tmax_abort_c:
            self.trigger_abort(f"THERMAL_ABORT: Tmax={sample.tmax_c:.1f} C >= {self.limits.tmax_abort_c:.1f} C")
        elif sample.tmax_c >= self.limits.tmax_warn_c:
            warnings.append(f"Thermal warning: Tmax={sample.tmax_c:.1f} C approaching {self.limits.tmax_abort_c:.1f} C")

        if sample.vin_v < self.limits.vin_min_abort_v:
            self.trigger_abort(f"LVC_ABORT: Vin={sample.vin_v:.2f} V < {self.limits.vin_min_abort_v:.2f} V (4S LiFePO4)")

        if sample.isum_a > self.limits.isum_max_abort_a:
            self.trigger_abort(f"OVERCURRENT_ABORT: Isum={sample.isum_a:.2f} A > {self.limits.isum_max_abort_a:.2f} A")

        if sample.v_servo_v < self.limits.vservo_min_abort_v:
            self.trigger_abort(f"SERVO_BROWNOUT_ABORT: Vservo={sample.v_servo_v:.2f} V < {self.limits.vservo_min_abort_v:.2f} V")

        return warnings

    def trigger_abort(self, reason: str) -> None:
        self.state.aborted = True
        self.state.abort_reason = reason
        self.safe_teardown(reason=reason)
        raise SafetyAbortError(reason)

    def step(self, cmd: DaughterUCommand, telemetry: TelemetrySample, dt_s: float = 0.1) -> dict[str, Any]:
        """Apply telemetry checks, hard ROM clamps, kinematic anti-collision interlocks, and slew limits."""
        if self.state.aborted:
            raise SafetyAbortError(f"Controller latched in ABORT state: {self.state.abort_reason}")

        warnings = self.check_telemetry(telemetry)
        interlocks: list[str] = []
        clamps: list[str] = []

        # 1. Hard ROM clamps (specs.ts exact bay angles + X-stern dive planes + tank thruster cap)
        dorsal_goal, c1 = clamp(cmd.dorsal_bay_deg, *self.limits.dorsal_bay_rom_deg)
        if c1:
            clamps.append(f"dorsal_bay clamped {cmd.dorsal_bay_deg:.1f} -> {dorsal_goal:.1f} deg")

        ventral_goal, c2 = clamp(cmd.ventral_bay_deg, *self.limits.ventral_bay_rom_deg)
        if c2:
            clamps.append(f"ventral_bay clamped {cmd.ventral_bay_deg:.1f} -> {ventral_goal:.1f} deg")

        port_goal, c3 = clamp(cmd.dive_plane_port_deg, *self.limits.dive_plane_rom_deg)
        if c3:
            clamps.append(f"dive_plane_port clamped {cmd.dive_plane_port_deg:.1f} -> {port_goal:.1f} deg")

        stbd_goal, c4 = clamp(cmd.dive_plane_stbd_deg, *self.limits.dive_plane_rom_deg)
        if c4:
            clamps.append(f"dive_plane_stbd clamped {cmd.dive_plane_stbd_deg:.1f} -> {stbd_goal:.1f} deg")

        thruster_goal, c5 = clamp(
            cmd.thruster_pct, -self.limits.thruster_tank_cap_pct, self.limits.thruster_tank_cap_pct
        )
        if c5:
            clamps.append(f"thruster tank-cap clamped {cmd.thruster_pct:.1f}% -> {thruster_goal:.1f}%")

        # 2. Kinematic anti-collision interlocks matching src/cad/antiCollision.ts
        is_hoisted = cmd.mother_hoisted or (cmd.mother_release_daughter_u < 0.85)
        ventral_open = (self.state.ventral_bay_deg > 2.0) or (ventral_goal > 2.0)
        dorsal_open = (self.state.dorsal_bay_deg > 5.0) or (dorsal_goal > 5.0)

        # ILK-03: Mother pocket door guard (mirrors antiCollision.ts minOpen = 0.85)
        if cmd.mother_release_daughter_u > 0.02 and cmd.mother_pocket_door_open < self.limits.mother_pocket_door_min_open:
            is_hoisted = True
            interlocks.append(
                "ILK-03: Mother ventral pocket doors < 85% open; holding Daughter-U hoisted/stowed"
            )

        # ILK-02: Hoisted inside Mother ventral moonpool -> refuse thruster > 25% (enforce 0% safe dock) & hold bays closed
        if is_hoisted:
            if abs(thruster_goal) > self.limits.thruster_ventral_open_cap_pct or abs(thruster_goal) > 0.0:
                interlocks.append(
                    f"ILK-02: Daughter-U hoisted/docked in Mother moonpool; refused thruster {thruster_goal:.1f}% -> 0.0%"
                )
                thruster_goal = 0.0
            if dorsal_goal > 0.0 or ventral_goal > 0.0:
                interlocks.append(
                    "ILK-02: Daughter-U hoisted in Mother moonpool; holding dorsal & ventral bays closed (0 deg) clear of hoist rail"
                )
                dorsal_goal = 0.0
                ventral_goal = 0.0

        # ILK-01: Ventral drop bay open -> refuse thruster > 25%
        if ventral_open and abs(thruster_goal) > self.limits.thruster_ventral_open_cap_pct:
            clamped_t = (
                self.limits.thruster_ventral_open_cap_pct
                if thruster_goal > 0
                else -self.limits.thruster_ventral_open_cap_pct
            )
            interlocks.append(
                f"ILK-01: Ventral drop bay open ({max(self.state.ventral_bay_deg, ventral_goal):.1f} deg); "
                f"refused thruster {thruster_goal:.1f}% -> capped at {clamped_t:.1f}%"
            )
            thruster_goal = clamped_t

        # ILK-04: Dorsal bay open -> cap thruster <= 40% to protect gullwing hinges
        if dorsal_open and abs(thruster_goal) > self.limits.thruster_dorsal_open_cap_pct:
            clamped_t = (
                self.limits.thruster_dorsal_open_cap_pct
                if thruster_goal > 0
                else -self.limits.thruster_dorsal_open_cap_pct
            )
            interlocks.append(
                f"ILK-04: Dorsal payload bay open; capped thruster {thruster_goal:.1f}% -> {clamped_t:.1f}%"
            )
            thruster_goal = clamped_t

        # 3. Slew-rate limiting
        self.state.dorsal_bay_deg = round(
            slew_toward(self.state.dorsal_bay_deg, dorsal_goal, self.limits.bay_slew_deg_per_s * dt_s), 2
        )
        self.state.ventral_bay_deg = round(
            slew_toward(self.state.ventral_bay_deg, ventral_goal, self.limits.bay_slew_deg_per_s * dt_s), 2
        )
        self.state.dive_plane_port_deg = round(
            slew_toward(self.state.dive_plane_port_deg, port_goal, self.limits.plane_slew_deg_per_s * dt_s), 2
        )
        self.state.dive_plane_stbd_deg = round(
            slew_toward(self.state.dive_plane_stbd_deg, stbd_goal, self.limits.plane_slew_deg_per_s * dt_s), 2
        )
        self.state.thruster_pct = round(
            slew_toward(self.state.thruster_pct, thruster_goal, self.limits.thruster_slew_pct_per_s * dt_s), 2
        )

        return {
            "state": asdict(self.state),
            "telemetry": asdict(telemetry),
            "clamps": clamps,
            "interlocks": interlocks,
            "warnings": warnings,
        }

    def safe_teardown(self, reason: str = "normal_shutdown") -> dict[str, Any]:
        """Immediate neutral safe state: kill thruster, zero dive planes, stow bays, disable outputs."""
        self.state.thruster_pct = 0.0
        self.state.esc_armed = False
        self.state.dive_plane_port_deg = 0.0
        self.state.dive_plane_stbd_deg = 0.0
        self.state.dorsal_bay_deg = 0.0
        self.state.ventral_bay_deg = 0.0
        disabled = list(self.state.torque_enabled_channels)
        self.state.torque_enabled_channels = []
        self._log(f"Safe neutral teardown complete (reason={reason}, disabled_channels={disabled}).")
        return {
            "reason": reason,
            "thruster_pwm_us": 1500,
            "esc_armed": False,
            "disabled_servo_channels": disabled,
            "state": asdict(self.state),
        }


def build_nominal_bus_probe() -> list[DetectedActuator]:
    return [
        DetectedActuator(0, "dorsal_bay_door", "MG90S", "SERVO_5V", 4.8, 6.0, 5.0, 0.75),
        DetectedActuator(1, "ventral_drop_bay_door", "MG90S", "SERVO_5V", 4.8, 6.0, 5.0, 0.75),
        DetectedActuator(2, "x_stern_dive_plane_port", "MG90S", "SERVO_5V", 4.8, 6.0, 5.0, 0.75),
        DetectedActuator(3, "x_stern_dive_plane_stbd", "MG90S", "SERVO_5V", 4.8, 6.0, 5.0, 0.75),
        DetectedActuator(4, "main_thruster", "T200", "BATT_12V8", 12.0, 16.0, 12.8, 8.0),
    ]


def run_dry_run_suite(manifest: dict[str, Any], emit_json: bool = False) -> int:
    results: list[dict[str, Any]] = []

    def record(test_id: str, name: str, passed: bool, detail: str) -> None:
        results.append({"id": test_id, "name": name, "passed": passed, "detail": detail})

    # TEST 1: Nominal actuator variant auto-detect + staggered torque-on boot
    ctrl = DaughterUController(manifest, dry_run=True)
    detected = ctrl.auto_detect_and_verify_bus(build_nominal_bus_probe())
    boot_timeline = ctrl.staggered_boot()
    boot_ok = (
        len(detected) == 5
        and len(ctrl.state.torque_enabled_channels) == 4
        and ctrl.state.esc_armed
        and boot_timeline[-1]["t_ms"] == 600
    )
    record(
        "DRY-01",
        "Actuator Variant Auto-Detect & Staggered Boot",
        boot_ok,
        f"Detected 4x MG90S (5V) + 1x T200 (12.8V); staggered 150ms/ch boot finished at t={boot_timeline[-1]['t_ms']}ms, ESC armed at 1500us.",
    )

    # TEST 2: Mixed-voltage bus refusal (inject 12V micro-servo lookalike on CH1 5V bus)
    bad_ctrl = DaughterUController(manifest, dry_run=True)
    bad_probe = build_nominal_bus_probe()
    bad_probe[1] = DetectedActuator(1, "ventral_drop_bay_door", "XC330_12V_LOOKALIKE", "SERVO_5V", 9.0, 14.8, 5.0, 0.80)
    mixed_refused = False
    mixed_msg = ""
    try:
        bad_ctrl.auto_detect_and_verify_bus(bad_probe)
    except MixedVoltageBusError as exc:
        mixed_refused = True
        mixed_msg = str(exc)
    record("DRY-02", "Mixed-Voltage Bus Refusal (12V on 5V Rail)", mixed_refused, mixed_msg)

    # TEST 3: Hard ROM clamps (dorsal 0..82, ventral 0..78, X-stern -30..+30, thruster +-50%)
    nom_tlm = TelemetrySample(vin_v=12.75, v_servo_v=4.96, isum_a=2.1, tmax_c=31.0)
    out = {}
    for _ in range(30):  # 3.0s at dt=0.1s so slew reaches clamped endpoints
        out = ctrl.step(
            DaughterUCommand(
                dorsal_bay_deg=115.0,
                ventral_bay_deg=-15.0,
                dive_plane_port_deg=55.0,
                dive_plane_stbd_deg=-48.0,
                thruster_pct=90.0,
            ),
            nom_tlm,
            dt_s=0.1,
        )
    st = out["state"]
    rom_ok = (
        st["dorsal_bay_deg"] == 82.0
        and st["ventral_bay_deg"] == 0.0
        and st["dive_plane_port_deg"] == 30.0
        and st["dive_plane_stbd_deg"] == -30.0
        and st["thruster_pct"] == 40.0  # capped to 40% because dorsal bay is open (ILK-04)
    )
    record(
        "DRY-03",
        "Hard ROM Angle Clamps & Dorsal-Open Cap",
        rom_ok,
        f"Commanded (115, -15, +55, -48 deg; 90% thrust) -> clamped to "
        f"({st['dorsal_bay_deg']}, {st['ventral_bay_deg']}, {st['dive_plane_port_deg']}, {st['dive_plane_stbd_deg']} deg; "
        f"{st['thruster_pct']}% thrust).",
    )

    # TEST 4: Kinematic interlock ILK-01 (refuse thruster > 25% while ventral drop bay is open)
    for _ in range(25):
        out = ctrl.step(
            DaughterUCommand(dorsal_bay_deg=0.0, ventral_bay_deg=78.0, thruster_pct=45.0),
            nom_tlm,
            dt_s=0.1,
        )
    ilk1_ok = out["state"]["ventral_bay_deg"] == 78.0 and out["state"]["thruster_pct"] <= 25.0 and any(
        "ILK-01" in msg for msg in out["interlocks"]
    )
    record(
        "DRY-04",
        "Kinematic Interlock ILK-01 (Ventral Bay Open -> Thruster <= 25%)",
        ilk1_ok,
        f"Ventral bay={out['state']['ventral_bay_deg']} deg, commanded 45% -> capped to {out['state']['thruster_pct']}% ({out['interlocks'][0]}).",
    )

    # TEST 5: Kinematic interlock ILK-02 (hoisted in Mother moonpool -> thruster 0%, bays closed)
    for _ in range(25):
        out = ctrl.step(
            DaughterUCommand(
                dorsal_bay_deg=60.0,
                ventral_bay_deg=60.0,
                thruster_pct=40.0,
                mother_hoisted=True,
                mother_release_daughter_u=0.0,
            ),
            nom_tlm,
            dt_s=0.1,
        )
    ilk2_ok = (
        out["state"]["thruster_pct"] == 0.0
        and out["state"]["dorsal_bay_deg"] == 0.0
        and out["state"]["ventral_bay_deg"] == 0.0
        and any("ILK-02" in msg for msg in out["interlocks"])
    )
    record(
        "DRY-05",
        "Kinematic Interlock ILK-02 (Hoisted in Mother -> Zero Thrust & Bays Closed)",
        ilk2_ok,
        f"Hoisted in Mother moonpool: thrust={out['state']['thruster_pct']}%, dorsal={out['state']['dorsal_bay_deg']} deg, ventral={out['state']['ventral_bay_deg']} deg.",
    )

    # TEST 6: Safety abort thresholds (Tmax >= 55C, Vin < 11.2V, Isum > 10.5A)
    abort_cases = [
        ("Tmax >= 55 C", TelemetrySample(vin_v=12.6, v_servo_v=4.95, isum_a=2.0, tmax_c=56.2), "THERMAL_ABORT"),
        ("Vin < 11.2 V", TelemetrySample(vin_v=11.05, v_servo_v=4.95, isum_a=2.0, tmax_c=32.0), "LVC_ABORT"),
        ("Isum > 10.5 A", TelemetrySample(vin_v=12.4, v_servo_v=4.90, isum_a=11.2, tmax_c=35.0), "OVERCURRENT_ABORT"),
    ]
    abort_notes: list[str] = []
    aborts_ok = True
    for label, bad_tlm, expected_code in abort_cases:
        c_test = DaughterUController(manifest, dry_run=True)
        c_test.auto_detect_and_verify_bus(build_nominal_bus_probe())
        c_test.staggered_boot()
        tripped = False
        try:
            c_test.step(DaughterUCommand(thruster_pct=30.0), bad_tlm, dt_s=0.1)
        except SafetyAbortError as exc:
            tripped = expected_code in str(exc) and c_test.state.aborted and c_test.state.thruster_pct == 0.0
            abort_notes.append(f"{label}->{expected_code}(OK)")
        if not tripped:
            aborts_ok = False
            abort_notes.append(f"{label}->FAILED")
    record("DRY-06", "Thermal / LVC / Over-Current Safety Aborts", aborts_ok, ", ".join(abort_notes))

    # TEST 7: Clean safe neutral teardown
    teardown = ctrl.safe_teardown("dry_run_complete")
    td_ok = (
        teardown["thruster_pwm_us"] == 1500
        and not teardown["esc_armed"]
        and teardown["state"]["thruster_pct"] == 0.0
        and teardown["state"]["dorsal_bay_deg"] == 0.0
        and teardown["state"]["ventral_bay_deg"] == 0.0
        and len(ctrl.state.torque_enabled_channels) == 0
    )
    record(
        "DRY-07",
        "Safe Neutral Teardown",
        td_ok,
        f"ESC set to {teardown['thruster_pwm_us']}us (disarmed), servos centered & disabled: {teardown['disabled_servo_channels']}.",
    )

    all_passed = all(r["passed"] for r in results)
    summary = {
        "controller": "F2F 1:12 Daughter-U Safe Controller",
        "execution_mode": "dry_run_simulated_telemetry",
        "physical_hardware_verified": False,
        "limits": asdict(ctrl.limits),
        "all_tests_passed": all_passed,
        "tests": results,
        "boot_timeline": boot_timeline,
    }

    if emit_json:
        print(json.dumps(summary, indent=2))
    else:
        print("=" * 78)
        print("F2F 1:12 DAUGHTER-U CONTROLLER --DRY-RUN SAFETY & TELEMETRY VERIFICATION")
        print("=" * 78)
        print("Execution Mode    : dry_run_simulated_telemetry (NO physical hardware energized)")
        print(
            f"Safety Thresholds : Tmax < {ctrl.limits.tmax_abort_c:.1f} C | "
            f"Vin >= {ctrl.limits.vin_min_abort_v:.1f} V | "
            f"Isum <= {ctrl.limits.isum_max_abort_a:.1f} A"
        )
        print(
            f"Hard ROM Clamps   : Dorsal {ctrl.limits.dorsal_bay_rom_deg} deg | "
            f"Ventral {ctrl.limits.ventral_bay_rom_deg} deg | "
            f"X-Stern {ctrl.limits.dive_plane_rom_deg} deg | "
            f"Tank Thrust +/-{ctrl.limits.thruster_tank_cap_pct:.0f}%"
        )
        print("-" * 78)
        for r in results:
            tag = "PASS" if r["passed"] else "FAIL"
            print(f"[{tag}] {r['id']} {r['name']}")
            print(f"       {r['detail']}")
        print("-" * 78)
        print(f"Overall Dry-Run   : {'PASS (7/7 safety gates verified)' if all_passed else 'FAIL'}")
        print("=" * 78)

    return 0 if all_passed else 1


def main() -> int:
    parser = argparse.ArgumentParser(
        description="F2F 1:12 Daughter-U Benchtop/Tank Demonstrator Controller"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run simulated telemetry, mixed-bus refusal, ROM clamp, interlock, and abort self-tests without hardware.",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        default=DEFAULT_MANIFEST,
        help="Path to hardware/parts_manifest.json",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Emit machine-readable JSON output.",
    )
    args = parser.parse_args()

    with args.manifest.open("r", encoding="utf-8") as f:
        manifest = json.load(f)

    if args.dry_run:
        return run_dry_run_suite(manifest, emit_json=args.json)

    print(
        "Live hardware mode requires running on the Seeed XIAO ESP32-S3 / Pico 2 W target "
        "after completing Gates 0a-0f in hardware/PRINT_AND_BUILD_README.txt.\n"
        "Re-run with --dry-run to execute full safety & interlock verification on a host computer.",
        file=sys.stderr,
    )
    return 2


if __name__ == "__main__":
    sys.exit(main())
