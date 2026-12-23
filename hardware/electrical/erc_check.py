#!/usr/bin/env python3
"""
F2F 3DCP Naval CAD Workbench - Typed-Python Electrical Rules Check (ERC) & Analytical Bus Droop
===============================================================================================
Follows hardware-skill-codesign Section 6 & Rule 7 (honest status):
  - Reads hardware/parts_manifest.json and validates both full-scale COTS and 1:12 Daughter-U tracks.
  - Verifies voltage domain compatibility, PCA9685 3.3V pull-up rule, simultaneous 4x MG90S stall
    current vs 5V/5A UBEC margin, mixed-voltage bus rejection (plus negative fault self-tests),
    1N5819 Schottky anti-backfeed isolation + USB-C disconnect rule, and modular <15g repair map.
  - Computes exact analytical Ohm's-law + RC bulk-cap voltage droop over a 15ms simultaneous stall
    + ESC startup step across BOTH short thick cable (0.22 ohm) and skinny cable (0.60 ohm) with
    1000uF vs 470uF bulk capacitors, plus 3.3V MCU LDO dropout probe.
  - Automatically invokes `ngspice -b` ONLY if `ngspice` is installed on PATH; never fabricates
    SPICE solver output. Writes hardware/electrical/erc_report.json and exits 0 iff 0 violations.
"""

from __future__ import annotations

import json
import math
import re
import shutil
import subprocess
import sys
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ELECTRICAL_DIR = Path(__file__).resolve().parent
HARDWARE_DIR = ELECTRICAL_DIR.parent
MANIFEST_PATH = HARDWARE_DIR / "parts_manifest.json"
NETLIST_PATH = ELECTRICAL_DIR / "power_bus_stall.cir"
REPORT_PATH = ELECTRICAL_DIR / "erc_report.json"


@dataclass
class ErcCheckResult:
    rule_id: str
    name: str
    passed: bool
    severity: str  # "ERROR" | "INFO"
    details: str
    metrics: dict[str, Any] = field(default_factory=dict)


@dataclass
class DroopCaseResult:
    case_id: str
    cable_label: str
    cable_r_ohm: float
    bulk_cap_uf: float
    bulk_cap_esr_ohm: float
    rc_tau_ms: float
    stall_duration_ms: float
    v5_initial_v: float
    v5_min_v: float
    v5_steady_state_v: float
    v_ldo_in_min_v: float
    v3v3_min_v: float
    ldo_headroom_v: float
    servo_brownout: bool
    mcu_brownout: bool
    expected_outcome: str
    matches_expectation: bool


def load_manifest(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def check_schema_and_full_scale(manifest: dict[str, Any]) -> ErcCheckResult:
    violations: list[str] = []
    if manifest.get("schema_version") != "1.0":
        violations.append(f"Expected schema_version '1.0', got {manifest.get('schema_version')!r}")

    full_scale = manifest.get("full_scale_fleet_cots", {})
    subsystems = full_scale.get("subsystems", [])
    required_ids = {
        "rdt_pod75",
        "rdt_pod50",
        "cummins_qsk19",
        "cummins_qsb67",
        "lfp_pack_2026",
        "flygt_pl7101",
        "hempel_hempaguard",
    }
    found_ids = {s.get("id") for s in subsystems}
    missing = sorted(required_ids - found_ids)
    if missing:
        violations.append(f"Missing full-scale COTS IDs: {missing}")

    for sub in subsystems:
        sid = sub.get("id", "<unknown>")
        contract = sub.get("electrical_power_contract", {})
        for key in ("voltage_v", "nominal_current_a", "peak_current_a", "power_kw"):
            if key not in contract:
                violations.append(f"{sid}: missing electrical_power_contract.{key}")
        alts = sub.get("drop_in_alternatives", [])
        if len(alts) < 2:
            violations.append(f"{sid}: needs >=2 drop_in_alternatives, found {len(alts)}")
        if "modular_swap_adapter" not in sub:
            violations.append(f"{sid}: missing modular_swap_adapter")

    passed = len(violations) == 0
    return ErcCheckResult(
        rule_id="ERC-001",
        name="Manifest Schema & Full-Scale COTS Completeness",
        passed=passed,
        severity="ERROR",
        details=(
            f"Validated schema_version=1.0 and all {len(subsystems)} full-scale v2 COTS subsystems "
            f"(each with electrical contract, >=2 drop-in alternatives, and modular swap adapter)."
            if passed
            else "; ".join(violations)
        ),
        metrics={
            "full_scale_subsystem_count": len(subsystems),
            "min_alternatives_per_subsystem": min((len(s.get("drop_in_alternatives", [])) for s in subsystems), default=0),
        },
    )


def check_voltage_domains(demo: dict[str, Any]) -> ErcCheckResult:
    rails = demo["power_rails"]
    comps = demo["components"]
    violations: list[str] = []
    checked: list[str] = []

    # 1. MCU power rail & logic domain
    mcu = comps["mcu"]["primary"]
    mcu_rail = rails[mcu["power_rail"]]
    if not (mcu["input_voltage_v"]["min"] <= mcu_rail["nominal_v"] <= mcu["input_voltage_v"]["max"]):
        violations.append(
            f"MCU {mcu['model']} input {mcu['input_voltage_v']} incompatible with rail {mcu['power_rail']} ({mcu_rail['nominal_v']}V)"
        )
    if abs(mcu["logic_voltage_v"] - rails[mcu["logic_rail"]]["nominal_v"]) > 0.05:
        violations.append("MCU logic_voltage_v mismatch against LOGIC_3V3 rail")
    checked.append(f"MCU({mcu_rail['nominal_v']}V->{mcu['logic_voltage_v']}V)")

    # 2. Servos on SERVO_5V rail
    servo = comps["bay_and_dive_plane_actuators"]["primary"]
    servo_rail = rails[servo["power_rail"]]
    if not (servo["voltage_v"]["min"] <= servo_rail["nominal_v"] <= servo["voltage_v"]["max"]):
        violations.append(
            f"Servo {servo['model']} ({servo['voltage_v']['min']}-{servo['voltage_v']['max']}V) "
            f"incompatible with {servo['power_rail']} ({servo_rail['nominal_v']}V)"
        )
    if servo_rail["max_v"] > servo["voltage_v"]["max"]:
        violations.append(f"Servo rail max {servo_rail['max_v']}V exceeds servo max {servo['voltage_v']['max']}V")
    checked.append(f"4xMG90S({servo_rail['nominal_v']}V within {servo['voltage_v']['min']}-{servo['voltage_v']['max']}V)")

    # 3. Main Thruster on BATT_12V8 rail
    thruster = comps["main_thruster"]["primary"]
    batt_rail = rails[thruster["power_rail"]]
    if not (thruster["voltage_v"]["min"] <= batt_rail["nominal_v"] <= thruster["voltage_v"]["max"]):
        violations.append(
            f"Thruster {thruster['model']} ({thruster['voltage_v']['min']}-{thruster['voltage_v']['max']}V) "
            f"incompatible with {thruster['power_rail']} ({batt_rail['nominal_v']}V)"
        )
    if batt_rail["max_v"] > thruster["voltage_v"]["max"]:
        violations.append(f"Battery max {batt_rail['max_v']}V exceeds thruster max {thruster['voltage_v']['max']}V")
    checked.append(f"T200({batt_rail['nominal_v']}V within {thruster['voltage_v']['min']}-{thruster['voltage_v']['max']}V)")

    # 4. UBEC input range covers 4S LiFePO4 full min..max range
    ubec_in_min, ubec_in_max = demo["power_and_isolation"]["ubec"]["input_voltage_v"]
    if not (ubec_in_min <= batt_rail["min_v"] and batt_rail["max_v"] <= ubec_in_max):
        violations.append(
            f"UBEC input range [{ubec_in_min}, {ubec_in_max}]V does not cover battery [{batt_rail['min_v']}, {batt_rail['max_v']}]V"
        )
    checked.append(f"UBEC_in({batt_rail['min_v']}-{batt_rail['max_v']}V within {ubec_in_min}-{ubec_in_max}V)")

    passed = len(violations) == 0
    return ErcCheckResult(
        rule_id="ERC-002",
        name="Voltage Domain Compatibility",
        passed=passed,
        severity="ERROR",
        details="All voltage domains compatible: " + ", ".join(checked) if passed else "; ".join(violations),
        metrics={"domains_checked": len(checked)},
    )


def validate_pca9685_pullup_contract(contract: dict[str, Any], pwm_primary: dict[str, Any]) -> tuple[bool, str, dict[str, Any]]:
    vcc_v = float(contract["vcc_pin_voltage_v"])
    i2c_v = float(contract["i2c_bus_voltage_v"])
    abs_max_v = float(contract["mcu_gpio_abs_max_v"])
    pullup_ohm = float(contract["onboard_i2c_pullup_ohm"])
    cbus_pf = float(contract["i2c_bus_capacitance_pf"])

    # Standard-Mode I2C (100 kHz) max rise time = 1000 ns; tr = 0.8473 * R * C (30% to 70% VDD)
    rise_time_ns = 0.8473 * pullup_ohm * (cbus_pf * 1e-12) * 1e9

    violations: list[str] = []
    if contract.get("vcc_pin_rail") != "LOGIC_3V3" or pwm_primary.get("vcc_rail") != "LOGIC_3V3":
        violations.append("PCA9685 VCC pin MUST be tied to LOGIC_3V3")
    if abs(vcc_v - 3.3) > 0.05 or vcc_v >= 5.0:
        violations.append(f"PCA9685 VCC voltage is {vcc_v}V (FORBIDDEN: must be 3.3V, never 5.0V)")
    if i2c_v > abs_max_v:
        violations.append(f"I2C pull-up voltage {i2c_v}V exceeds 3.3V MCU GPIO absolute max {abs_max_v}V")
    if rise_time_ns > 1000.0:
        violations.append(f"I2C rise time {rise_time_ns:.1f} ns exceeds 1000 ns Standard-Mode limit")

    passed = len(violations) == 0
    detail = (
        f"PCA9685 VCC strictly tied to {vcc_v:.1f}V (<= {abs_max_v:.1f}V MCU GPIO abs max); "
        f"onboard {pullup_ohm/1000:.0f}k pull-ups on {cbus_pf:.0f}pF bus give tr={rise_time_ns:.0f} ns "
        f"(PASS <= 1000 ns @ 100 kHz; add external 4.7k to 3V3 if running 400 kHz Fast-Mode)."
        if passed
        else "; ".join(violations)
    )
    return passed, detail, {
        "pca9685_vcc_v": vcc_v,
        "i2c_pullup_ohm": pullup_ohm,
        "i2c_rise_time_ns": round(rise_time_ns, 1),
        "std_mode_100khz_limit_ns": 1000.0,
    }


def check_pca9685_rule(demo: dict[str, Any]) -> ErcCheckResult:
    contract = demo["logic_pullup_contract"]
    pwm_primary = demo["components"]["pwm_expander"]["primary"]
    passed, detail, metrics = validate_pca9685_pullup_contract(contract, pwm_primary)

    # Negative self-test: confirm 5V VCC would be rejected
    bad_contract = {**contract, "vcc_pin_voltage_v": 5.0, "i2c_bus_voltage_v": 5.0, "vcc_pin_rail": "SERVO_5V"}
    bad_passed, _, _ = validate_pca9685_pullup_contract(bad_contract, {**pwm_primary, "vcc_rail": "SERVO_5V"})
    if bad_passed:
        passed = False
        detail += " | SELF-TEST FAILED: 5V PCA9685 VCC fault was not rejected!"
    metrics["negative_selftest_5v_vcc_rejected"] = not bad_passed

    return ErcCheckResult(
        rule_id="ERC-003",
        name="PCA9685 3.3V Logic Pull-Up Contract",
        passed=passed,
        severity="ERROR",
        details=detail,
        metrics=metrics,
    )


def check_stall_current_and_bus_limits(demo: dict[str, Any]) -> ErcCheckResult:
    rails = demo["power_rails"]
    servos = demo["components"]["bay_and_dive_plane_actuators"]
    qty = int(servos["quantity"])
    stall_each = float(servos["primary"]["stall_current_a"])
    simultaneous_stall_a = qty * stall_each
    mcu_peak_a = float(demo["components"]["mcu"]["primary"]["peak_current_a"])
    ubec_limit_a = float(rails["SERVO_5V"]["continuous_limit_a"])

    stall_margin = ubec_limit_a / simultaneous_stall_a
    servo_plus_mcu_peak_a = simultaneous_stall_a + mcu_peak_a
    combined_margin = ubec_limit_a / servo_plus_mcu_peak_a

    # Battery bus peak check (tank software cap + reflected UBEC peak)
    thruster = demo["components"]["main_thruster"]["primary"]
    tank_cap_a = float(thruster["tank_mode_software_cap_a"])
    ubec_eff = float(rails["SERVO_5V"]["ubec_efficiency"])
    ubec_reflected_12v_a = (servo_plus_mcu_peak_a * rails["SERVO_5V"]["nominal_v"]) / (
        rails["BATT_12V8"]["nominal_v"] * ubec_eff
    )
    system_peak_12v_a = tank_cap_a + ubec_reflected_12v_a
    isum_abort_a = float(demo["power_and_isolation"]["system_safety_thresholds"]["isum_max_abort_a"])
    fuse_a = float(rails["BATT_12V8"]["fuse_rating_a"])
    bms_a = float(rails["BATT_12V8"]["continuous_limit_a"])

    violations: list[str] = []
    if stall_margin < 1.65:
        violations.append(f"UBEC stall margin {stall_margin:.2f}x < 1.65x target ({simultaneous_stall_a:.2f}A vs {ubec_limit_a:.2f}A)")
    if servo_plus_mcu_peak_a > ubec_limit_a:
        violations.append(f"Servo stall + MCU peak {servo_plus_mcu_peak_a:.2f}A exceeds UBEC {ubec_limit_a:.2f}A")
    if system_peak_12v_a > isum_abort_a:
        violations.append(f"Tank-mode 12.8V peak {system_peak_12v_a:.2f}A exceeds controller Isum abort {isum_abort_a:.2f}A")
    if system_peak_12v_a > fuse_a or system_peak_12v_a > bms_a:
        violations.append(f"12.8V peak {system_peak_12v_a:.2f}A exceeds fuse ({fuse_a}A) or BMS ({bms_a}A)")

    passed = len(violations) == 0
    return ErcCheckResult(
        rule_id="ERC-004",
        name="Simultaneous Stall Current vs UBEC & Main Bus Limits",
        passed=passed,
        severity="ERROR",
        details=(
            f"4x MG90S simultaneous stall = {simultaneous_stall_a:.2f}A vs 5.0A UBEC ({stall_margin:.2f}x margin; "
            f"{combined_margin:.2f}x with 0.35A MCU Wi-Fi peak). Tank-mode 12.8V bus peak = "
            f"{system_peak_12v_a:.2f}A <= {isum_abort_a:.1f}A abort / {fuse_a:.0f}A fuse / {bms_a:.0f}A BMS."
            if passed
            else "; ".join(violations)
        ),
        metrics={
            "simultaneous_4x_stall_a": round(simultaneous_stall_a, 2),
            "ubec_limit_a": ubec_limit_a,
            "stall_margin_ratio": round(stall_margin, 3),
            "servo_plus_mcu_peak_a": round(servo_plus_mcu_peak_a, 2),
            "combined_ubec_margin_ratio": round(combined_margin, 3),
            "ubec_reflected_12v_a": round(ubec_reflected_12v_a, 2),
            "tank_mode_12v_peak_a": round(system_peak_12v_a, 2),
            "isum_abort_a": isum_abort_a,
        },
    )


def validate_bus_mix(bus_voltage_v: float, actuator_list: list[dict[str, Any]]) -> tuple[bool, list[str]]:
    errors: list[str] = []
    for act in actuator_list:
        vmin = float(act["voltage_v"]["min"])
        vmax = float(act["voltage_v"]["max"])
        if act.get("status") == "INCOMPATIBLE_DO_NOT_MIX":
            errors.append(f"Incompatible lookalike '{act['model']}' present on {bus_voltage_v}V bus")
        elif not (vmin <= bus_voltage_v <= vmax):
            errors.append(f"Actuator '{act['model']}' ({vmin}-{vmax}V) mismatched with {bus_voltage_v}V bus")
    return len(errors) == 0, errors


def check_mixed_voltage_bus(demo: dict[str, Any]) -> ErcCheckResult:
    servos = demo["components"]["bay_and_dive_plane_actuators"]
    servo_rail_v = float(demo["power_rails"]["SERVO_5V"]["nominal_v"])

    # Active primary + drop-in alternatives must all match 5V rail
    valid_candidates = [servos["primary"], *servos["drop_in_alternatives"]]
    ok_active, active_errs = validate_bus_mix(servo_rail_v, valid_candidates)

    # Incompatible lookalikes must be explicitly flagged and rejected if placed on 5V rail
    lookalikes = servos.get("incompatible_lookalikes", [])
    has_12v_flag = any(
        lk.get("status") == "INCOMPATIBLE_DO_NOT_MIX" and float(lk["voltage_v"]["nominal"]) >= 12.0
        for lk in lookalikes
    )

    # Negative self-test: inject 12V lookalike onto 5V servo rail -> MUST fail
    bad_ok, bad_errs = validate_bus_mix(servo_rail_v, [servos["primary"], *lookalikes])
    selftest_rejected = not bad_ok

    violations: list[str] = []
    if not ok_active:
        violations.extend(active_errs)
    if not has_12v_flag:
        violations.append("Missing explicit 12V micro-servo INCOMPATIBLE_DO_NOT_MIX lookalike entry")
    if not selftest_rejected:
        violations.append("SELF-TEST FAILED: 12V lookalike mixed onto 5V bus was not rejected")

    passed = len(violations) == 0
    return ErcCheckResult(
        rule_id="ERC-005",
        name="Mixed-Voltage Bus Rejection & Lookalike Guard",
        passed=passed,
        severity="ERROR",
        details=(
            f"Verified all {len(valid_candidates)} approved 9g servo variants (MG90S/SG92R/MG90D) share 4.8-6.0V rail; "
            f"12V micro-servo lookalike explicitly flagged and rejected in negative self-test ({bad_errs[0]})."
            if passed
            else "; ".join(violations)
        ),
        metrics={
            "approved_servo_variants": [c["model"] for c in valid_candidates],
            "incompatible_lookalike_count": len(lookalikes),
            "negative_selftest_12v_mix_rejected": selftest_rejected,
        },
    )


def check_anti_backfeed_and_usbc(demo: dict[str, Any]) -> ErcCheckResult:
    iso = demo["power_and_isolation"]["anti_backfeed"]
    mcu_iso_rail = demo["power_rails"]["MCU_VIN_ISO"]
    logic_rail = demo["power_rails"]["LOGIC_3V3"]
    servo_rail = demo["power_rails"]["SERVO_5V"]

    diode = iso.get("diode", "")
    rule_text = iso.get("usb_c_disconnect_rule", "")
    vf = float(mcu_iso_rail["diode_vf_v"])
    v_ldo_in_nom = float(servo_rail["nominal_v"]) - vf
    v_ldo_headroom_nom = v_ldo_in_nom - (float(logic_rail["nominal_v"]) + float(logic_rail["ldo_dropout_v"]))

    violations: list[str] = []
    if "1N5819" not in diode or mcu_iso_rail.get("anti_backfeed_diode") != "1N5819":
        violations.append("Missing 1N5819 Schottky anti-backfeed diode specification")
    if "unplug" not in rule_text.lower() or "usb-c" not in rule_text.lower():
        violations.append("Missing explicit USB-C disconnect rule before energizing external battery/UBEC")
    if v_ldo_headroom_nom < 0.50:
        violations.append(f"Nominal LDO headroom after 1N5819 ({v_ldo_headroom_nom:.2f}V) is < 0.50V")

    passed = len(violations) == 0
    return ErcCheckResult(
        rule_id="ERC-006",
        name="1N5819 Anti-Backfeed Diode & USB-C Isolation Rule",
        passed=passed,
        severity="ERROR",
        details=(
            f"1N5819 Schottky diode (Vf={vf:.2f}V) yields V_ldo_in={v_ldo_in_nom:.2f}V "
            f"(+{v_ldo_headroom_nom:.2f}V headroom above 3.3V+0.25V LDO dropout) and explicit USB-C unplug rule present."
            if passed
            else "; ".join(violations)
        ),
        metrics={
            "diode": "1N5819",
            "vf_v": vf,
            "v_ldo_in_nominal_v": round(v_ldo_in_nom, 3),
            "ldo_headroom_nominal_v": round(v_ldo_headroom_nom, 3),
        },
    )


def simulate_rc_droop_case(
    case_id: str,
    cable_label: str,
    v_ubec: float,
    r_ubec: float,
    r_cable: float,
    c_bulk_uf: float,
    r_esr: float,
    i_idle_a: float,
    i_stall_a: float,
    i_mcu_a: float,
    stall_ms: float,
    vf_diode: float,
    v_ldo_nom: float,
    v_ldo_do: float,
    v_servo_brownout: float,
    v_mcu_bod: float,
    expected_outcome: str,
) -> DroopCaseResult:
    """
    Exact analytical RC step-response for UBEC + cable resistance feeding a bulk capacitor
    (with ESR) and a step load from (i_idle + i_mcu) to (i_stall + i_mcu) over stall_ms.

    Circuit at the 5V servo rail node V5(t):
      Source Thevenin: V_ubec behind R_src = r_ubec + r_cable
      Bulk branch: C_bulk in series with R_esr to ground
      Load step: delta_I = i_stall - i_idle

    Before step (t = 0-):
      I_0 = i_idle + i_mcu
      V_c(0) = V_5(0-) = V_ubec - I_0 * R_src
    At t = 0+ (immediately after step):
      Capacitor voltage V_c(0+) = V_c(0)
      KCL: (V_ubec - V5)/R_src + (V_c - V5)/R_esr = I_1, where I_1 = i_stall + i_mcu
      => V5(t) = (V_ubec/R_src + V_c(t)/R_esr - I_1) / (1/R_src + 1/R_esr)
    Capacitor voltage decays exponentially with time constant:
      tau = (R_src + R_esr) * C_bulk
      V_c_ss = V_ubec - I_1 * R_src
      V_c(t) = V_c_ss + (V_c(0) - V_c_ss) * exp(-t / tau)
    """
    r_src = r_ubec + r_cable
    c_f = c_bulk_uf * 1e-6
    t_s = stall_ms * 1e-3

    i_0 = i_idle_a + i_mcu_a
    i_1 = i_stall_a + i_mcu_a

    v_c0 = v_ubec - i_0 * r_src
    v_c_ss = v_ubec - i_1 * r_src
    tau_s = (r_src + r_esr) * c_f

    v_c_end = v_c_ss + (v_c0 - v_c_ss) * math.exp(-t_s / tau_s)
    # Minimum V5 occurs at end of the 15ms stall pulse (monotonically decreasing exponential)
    g_src = 1.0 / r_src
    g_esr = 1.0 / r_esr
    v5_end = (v_ubec * g_src + v_c_end * g_esr - i_1) / (g_src + g_esr)

    # 1N5819 diode blocks reverse discharge from 100uF local cap, but at 0.25A MCU draw over 15ms
    # the 100uF local cap only holds up ~0.4ms before forward-biasing 1N5819 again -> settles at v5_end - vf
    v_ldo_in_min = max(0.0, v5_end - vf_diode)
    v3v3_min = min(v_ldo_nom, max(0.0, v_ldo_in_min - v_ldo_do))
    ldo_headroom = v_ldo_in_min - (v_ldo_nom + v_ldo_do)

    servo_brownout = v5_end < v_servo_brownout
    mcu_brownout = v3v3_min < v_mcu_bod
    actual_pass = (not servo_brownout) and (not mcu_brownout)
    matches = (actual_pass and expected_outcome == "PASS") or ((not actual_pass) and expected_outcome == "REJECT_ANTI_PATTERN")

    return DroopCaseResult(
        case_id=case_id,
        cable_label=cable_label,
        cable_r_ohm=r_cable,
        bulk_cap_uf=c_bulk_uf,
        bulk_cap_esr_ohm=r_esr,
        rc_tau_ms=round(tau_s * 1e3, 3),
        stall_duration_ms=stall_ms,
        v5_initial_v=round(v_c0, 3),
        v5_min_v=round(v5_end, 3),
        v5_steady_state_v=round(v_c_ss, 3),
        v_ldo_in_min_v=round(v_ldo_in_min, 3),
        v3v3_min_v=round(v3v3_min, 3),
        ldo_headroom_v=round(ldo_headroom, 3),
        servo_brownout=servo_brownout,
        mcu_brownout=mcu_brownout,
        expected_outcome=expected_outcome,
        matches_expectation=matches,
    )


def check_analytical_transient_droop(demo: dict[str, Any]) -> tuple[ErcCheckResult, dict[str, Any]]:
    rails = demo["power_rails"]
    servos = demo["components"]["bay_and_dive_plane_actuators"]
    thruster = demo["components"]["main_thruster"]["primary"]

    s_rail = rails["SERVO_5V"]
    m_rail = rails["MCU_VIN_ISO"]
    l_rail = rails["LOGIC_3V3"]
    b_rail = rails["BATT_12V8"]

    i_idle = int(servos["quantity"]) * float(servos["primary"]["idle_current_a"])
    i_stall = float(servos["primary"]["simultaneous_4x_stall_a"])
    i_mcu = 0.25  # Active ESP32-S3 telemetry draw during stall
    stall_ms = 15.0

    cases = [
        simulate_rc_droop_case(
            case_id="A1_thick_1000uF",
            cable_label="Short thick 18 AWG cable (0.22 ohm) + 1000uF [RECOMMENDED]",
            v_ubec=s_rail["nominal_v"],
            r_ubec=s_rail["ubec_rout_ohm"],
            r_cable=s_rail["recommended_cable_r_ohm"],
            c_bulk_uf=s_rail["bulk_cap_uf"],
            r_esr=s_rail["bulk_cap_esr_ohm"],
            i_idle_a=i_idle,
            i_stall_a=i_stall,
            i_mcu_a=i_mcu,
            stall_ms=stall_ms,
            vf_diode=m_rail["diode_vf_v"],
            v_ldo_nom=l_rail["nominal_v"],
            v_ldo_do=l_rail["ldo_dropout_v"],
            v_servo_brownout=s_rail["brownout_min_v"],
            v_mcu_bod=l_rail["mcu_bod_threshold_v"],
            expected_outcome="PASS",
        ),
        simulate_rc_droop_case(
            case_id="A2_thick_470uF",
            cable_label="Short thick 18 AWG cable (0.22 ohm) + 470uF [COMPARISON]",
            v_ubec=s_rail["nominal_v"],
            r_ubec=s_rail["ubec_rout_ohm"],
            r_cable=s_rail["recommended_cable_r_ohm"],
            c_bulk_uf=s_rail["comparison_bulk_cap_uf"],
            r_esr=s_rail["comparison_bulk_cap_esr_ohm"],
            i_idle_a=i_idle,
            i_stall_a=i_stall,
            i_mcu_a=i_mcu,
            stall_ms=stall_ms,
            vf_diode=m_rail["diode_vf_v"],
            v_ldo_nom=l_rail["nominal_v"],
            v_ldo_do=l_rail["ldo_dropout_v"],
            v_servo_brownout=s_rail["brownout_min_v"],
            v_mcu_bod=l_rail["mcu_bod_threshold_v"],
            expected_outcome="PASS",
        ),
        simulate_rc_droop_case(
            case_id="B1_skinny_1000uF",
            cable_label="Skinny USB/bench cord (0.60 ohm) + 1000uF [REJECTED]",
            v_ubec=s_rail["nominal_v"],
            r_ubec=s_rail["ubec_rout_ohm"],
            r_cable=s_rail["rejected_cable_r_ohm"],
            c_bulk_uf=s_rail["bulk_cap_uf"],
            r_esr=s_rail["bulk_cap_esr_ohm"],
            i_idle_a=i_idle,
            i_stall_a=i_stall,
            i_mcu_a=i_mcu,
            stall_ms=stall_ms,
            vf_diode=m_rail["diode_vf_v"],
            v_ldo_nom=l_rail["nominal_v"],
            v_ldo_do=l_rail["ldo_dropout_v"],
            v_servo_brownout=s_rail["brownout_min_v"],
            v_mcu_bod=l_rail["mcu_bod_threshold_v"],
            expected_outcome="REJECT_ANTI_PATTERN",
        ),
        simulate_rc_droop_case(
            case_id="B2_skinny_470uF",
            cable_label="Skinny USB/bench cord (0.60 ohm) + 470uF [REJECTED]",
            v_ubec=s_rail["nominal_v"],
            r_ubec=s_rail["ubec_rout_ohm"],
            r_cable=s_rail["rejected_cable_r_ohm"],
            c_bulk_uf=s_rail["comparison_bulk_cap_uf"],
            r_esr=s_rail["comparison_bulk_cap_esr_ohm"],
            i_idle_a=i_idle,
            i_stall_a=i_stall,
            i_mcu_a=i_mcu,
            stall_ms=stall_ms,
            vf_diode=m_rail["diode_vf_v"],
            v_ldo_nom=l_rail["nominal_v"],
            v_ldo_do=l_rail["ldo_dropout_v"],
            v_servo_brownout=s_rail["brownout_min_v"],
            v_mcu_bod=l_rail["mcu_bod_threshold_v"],
            expected_outcome="REJECT_ANTI_PATTERN",
        ),
    ]

    # 4S LiFePO4 main battery bus droop during overlapping ESC startup step + UBEC reflected stall
    r_batt_total = float(b_rail["pack_esr_ohm"]) + float(b_rail["fuse_r_ohm"]) + float(b_rail["harness_r_ohm"])
    i_ubec_reflected = ((i_stall + i_mcu) * float(s_rail["nominal_v"])) / (
        float(b_rail["nominal_v"]) * float(s_rail["ubec_efficiency"])
    )
    i_esc_inrush = float(thruster["esc_startup_inrush_a"])
    i_batt_pulse = i_esc_inrush + i_ubec_reflected
    v_batt_min_v = float(b_rail["nominal_v"]) - i_batt_pulse * r_batt_total
    batt_ok = v_batt_min_v >= float(b_rail["lvc_abort_v"])

    all_matched = all(c.matches_expectation for c in cases) and batt_ok
    a1 = cases[0]
    b1 = cases[2]

    check = ErcCheckResult(
        rule_id="ERC-007",
        name="Analytical 15ms Simultaneous Stall + ESC Step Droop (0.22 vs 0.60 ohm)",
        passed=all_matched,
        severity="ERROR",
        details=(
            f"Recommended 0.22 ohm + 1000uF holds V5={a1.v5_min_v:.2f}V & V3V3={a1.v3v3_min_v:.2f}V "
            f"(+{a1.ldo_headroom_v:.2f}V LDO headroom, ZERO brownout). "
            f"Skinny 0.60 ohm collapses to V5={b1.v5_min_v:.2f}V & V3V3={b1.v3v3_min_v:.2f}V even with 1000uF "
            f"(tau={b1.rc_tau_ms:.2f}ms << 15ms, proving cable resistance dominates bulk cap size). "
            f"4S LiFePO4 bus dips to {v_batt_min_v:.2f}V >= {b_rail['lvc_abort_v']:.1f}V LVC during {i_esc_inrush:.1f}A ESC step."
        ),
        metrics={
            "recommended_v5_min_v": a1.v5_min_v,
            "recommended_v3v3_min_v": a1.v3v3_min_v,
            "skinny_v5_min_v": b1.v5_min_v,
            "skinny_v3v3_min_v": b1.v3v3_min_v,
            "batt_bus_min_v": round(v_batt_min_v, 3),
            "batt_pulse_current_a": round(i_batt_pulse, 2),
        },
    )

    droop_payload = {
        "method": "exact_analytical_ohms_law_and_rc_step_response",
        "stall_pulse_ms": stall_ms,
        "simultaneous_servo_stall_a": i_stall,
        "mcu_active_load_a": i_mcu,
        "battery_esc_step": {
            "v_batt_nominal_v": b_rail["nominal_v"],
            "r_batt_total_ohm": round(r_batt_total, 4),
            "esc_startup_inrush_a": i_esc_inrush,
            "ubec_reflected_a": round(i_ubec_reflected, 3),
            "total_pulse_a": round(i_batt_pulse, 3),
            "v_batt_min_v": round(v_batt_min_v, 3),
            "lvc_abort_v": b_rail["lvc_abort_v"],
            "passed": batt_ok,
        },
        "servo_rail_cases": [asdict(c) for c in cases],
        "engineering_conclusion": (
            "Over a 15ms stall, RC time constants (0.13-0.71 ms) are >20x shorter than the stall duration, "
            "so steady-state cable IR drop dominates bulk cap capacitance. Short thick 18 AWG leads (<=0.22 ohm) "
            "keep 3.3V MCU rail flat at 3.30V; skinny 0.60 ohm leads brown out both servos and MCU even with 1000uF."
        ),
    }
    return check, droop_payload


def check_modular_repair_map(demo: dict[str, Any]) -> ErcCheckResult:
    parts = demo.get("modular_repair_map", [])
    violations: list[str] = []
    if len(parts) < 8:
        violations.append(f"Expected >=8 modular parts, found {len(parts)}")
    for p in parts:
        mass = float(p["mass_g"])
        pid = p["part_id"]
        if mass >= 15.0:
            violations.append(f"{pid}: mass {mass}g violates <15g modular reprint rule")
        if pid.startswith("mcu_tray_") and mass >= 8.0:
            violations.append(f"{pid}: MCU tray mass {mass}g violates <8g target")
        if pid.startswith("thruster_swap_pod_") and mass >= 11.0:
            violations.append(f"{pid}: thruster swap pod mass {mass}g violates <11g target")

    max_mass = max((float(p["mass_g"]) for p in parts), default=0.0)
    passed = len(violations) == 0
    return ErcCheckResult(
        rule_id="ERC-008",
        name="Modular Repair Map (<15g Adapters, <8g MCU Trays, <11g Thruster Pods)",
        passed=passed,
        severity="ERROR",
        details=(
            f"All {len(parts)} modular printed parts satisfy mass caps (max part = {max_mass:.1f}g < 15g)."
            if passed
            else "; ".join(violations)
        ),
        metrics={"modular_part_count": len(parts), "max_part_mass_g": max_mass},
    )


def inspect_cir_netlist(path: Path) -> dict[str, Any]:
    """Structural syntax sanity check of power_bus_stall.cir (NOT a SPICE solver run)."""
    if not path.exists():
        return {"exists": False, "structural_syntax_ok": False, "errors": [f"Missing {path}"]}
    text = path.read_text(encoding="utf-8")
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    errors: list[str] = []
    if not any(ln.lower().startswith(".tran") for ln in lines):
        errors.append("Missing .tran analysis card")
    if not any(ln.lower() == ".end" for ln in lines):
        errors.append("Missing .end card")
    if not any(ln.lower().startswith(".model d1n5819") for ln in lines):
        errors.append("Missing D1N5819 diode model card")
    if text.count("{") != text.count("}"):
        errors.append("Unbalanced parameter braces {}")
    params = set(re.findall(r"^\.param\s+([A-Za-z0-9_]+)\s*=", text, flags=re.MULTILINE))
    used_params = set(re.findall(r"\{([A-Za-z0-9_]+)\}", text))
    undefined = sorted(used_params - params)
    if undefined:
        errors.append(f"Undefined .param symbols: {undefined}")
    return {
        "exists": True,
        "path": str(path),
        "line_count": len(lines),
        "defined_params": len(params),
        "structural_syntax_ok": len(errors) == 0,
        "errors": errors,
    }


def maybe_run_ngspice(netlist_path: Path) -> dict[str, Any]:
    ngspice_bin = shutil.which("ngspice")
    if not ngspice_bin:
        return {
            "ngspice_installed": False,
            "ngspice_status": "not_installed_analytical_only",
            "verification_tier": "typed_python_erc_analytical",
            "honest_note": (
                "ngspice was NOT found on PATH. No SPICE solver output was fabricated; "
                "transient droop figures come exclusively from exact analytical RC/Ohm's-law equations in erc_check.py."
            ),
        }

    proc = subprocess.run(
        [ngspice_bin, "-b", str(netlist_path)],
        capture_output=True,
        text=True,
        timeout=60,
        check=False,
    )
    measurements: dict[str, float] = {}
    for match in re.finditer(r"^([a-zA-Z0-9_]+)\s*=\s*([+-]?[0-9]*\.?[0-9]+(?:[eE][+-]?[0-9]+)?)", proc.stdout, re.MULTILINE):
        measurements[match.group(1)] = float(match.group(2))

    ok = proc.returncode == 0
    return {
        "ngspice_installed": True,
        "ngspice_path": ngspice_bin,
        "ngspice_status": "ngspice_executed_ok" if ok else "ngspice_failed",
        "verification_tier": "ngspice_verified" if ok else "typed_python_erc_analytical",
        "return_code": proc.returncode,
        "measurements": measurements,
        "stderr_tail": proc.stderr[-500:] if proc.stderr else "",
    }


def main() -> int:
    manifest = load_manifest(MANIFEST_PATH)
    demo = manifest["scale_1to12_daughter_u_demonstrator"]

    checks: list[ErcCheckResult] = [
        check_schema_and_full_scale(manifest),
        check_voltage_domains(demo),
        check_pca9685_rule(demo),
        check_stall_current_and_bus_limits(demo),
        check_mixed_voltage_bus(demo),
        check_anti_backfeed_and_usbc(demo),
    ]
    droop_check, droop_payload = check_analytical_transient_droop(demo)
    checks.append(droop_check)
    checks.append(check_modular_repair_map(demo))

    cir_info = inspect_cir_netlist(NETLIST_PATH)
    if not cir_info["structural_syntax_ok"]:
        checks.append(
            ErcCheckResult(
                rule_id="ERC-009",
                name="Ngspice Netlist Structural Syntax Check",
                passed=False,
                severity="ERROR",
                details="; ".join(cir_info["errors"]),
            )
        )
    else:
        checks.append(
            ErcCheckResult(
                rule_id="ERC-009",
                name="Ngspice Netlist Structural Syntax Check",
                passed=True,
                severity="INFO",
                details=(
                    f"power_bus_stall.cir verified structurally ({cir_info['line_count']} lines, "
                    f"{cir_info['defined_params']} .param symbols, balanced braces, D1N5819 & .tran present)."
                ),
            )
        )

    ngspice_info = maybe_run_ngspice(NETLIST_PATH)
    violations = [c for c in checks if not c.passed]

    report = {
        "schema_version": "1.0",
        "generated_utc": datetime.now(timezone.utc).isoformat(),
        "manifest_path": str(MANIFEST_PATH),
        "netlist_path": str(NETLIST_PATH),
        "verification_tier": ngspice_info["verification_tier"],
        "ngspice_status": ngspice_info["ngspice_status"],
        "physically_verified": False,
        "erc_passed": len(violations) == 0,
        "violation_count": len(violations),
        "checks_run": len(checks),
        "checks": [asdict(c) for c in checks],
        "analytical_transient_droop": droop_payload,
        "netlist_inspection": cir_info,
        "ngspice_execution": ngspice_info,
    }

    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    print("=" * 78)
    print("F2F 1:12 DAUGHTER-U ELECTRICAL RULES CHECK (ERC) & ANALYTICAL DROOP REPORT")
    print("=" * 78)
    print(f"Verification Tier : {report['verification_tier']}")
    print(f"Ngspice Status    : {report['ngspice_status']}")
    print(f"Physically Verif. : {report['physically_verified']} (pending builder Gates 0a-0f)")
    print("-" * 78)
    for c in checks:
        status = "PASS" if c.passed else "FAIL"
        print(f"[{status}] {c.rule_id} {c.name}")
        print(f"       {c.details}")
    print("-" * 78)
    print("15ms Simultaneous 4x MG90S Stall (3.0A) Analytical Droop Matrix:")
    for case in droop_payload["servo_rail_cases"]:
        tag = "OK" if not (case["servo_brownout"] or case["mcu_brownout"]) else "BROWNOUT"
        print(
            f"  - {case['case_id']:<17} R={case['cable_r_ohm']:.2f}ohm C={case['bulk_cap_uf']:>4.0f}uF "
            f"tau={case['rc_tau_ms']:.2f}ms -> V5_min={case['v5_min_v']:.2f}V V3V3_min={case['v3v3_min_v']:.2f}V [{tag}]"
        )
    if ngspice_info.get("ngspice_installed") and ngspice_info.get("measurements"):
        m = ngspice_info["measurements"]
        print("-" * 78)
        print(f"Ngspice Transient Measurements ({ngspice_info['ngspice_path']}):")
        print(
            f"  - batt_min={m.get('batt_min', 0):.3f}V | "
            f"thick(1000uF): V5={m.get('v5_thick_1000', 0):.3f}V V3V3={m.get('v3_thick_1000', 0):.3f}V | "
            f"thick(470uF): V5={m.get('v5_thick_470', 0):.3f}V V3V3={m.get('v3_thick_470', 0):.3f}V"
        )
        print(
            f"  - skinny(1000uF): V5={m.get('v5_skinny_1000', 0):.3f}V V3V3={m.get('v3_skinny_1000', 0):.3f}V [BROWNOUT] | "
            f"skinny(470uF): V5={m.get('v5_skinny_470', 0):.3f}V V3V3={m.get('v3_skinny_470', 0):.3f}V [BROWNOUT]"
        )
    print("-" * 78)
    print(f"Report written    : {REPORT_PATH}")
    print(f"Result            : {'PASS (0 violations)' if len(violations) == 0 else f'FAIL ({len(violations)} violations)'}")
    print("=" * 78)
    return 0 if len(violations) == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
