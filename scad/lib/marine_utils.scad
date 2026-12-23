// =============================================================================
// scad/lib/marine_utils.scad — Watertight Naval Geometry & Print-Codesign Lib
// Produces strictly 2-manifold polyhedron() solids with exact CW-from-outside
// OpenSCAD winding verified under OpenSCAD 2026 Manifold backend.
// =============================================================================

include <../params.scad>;

// ---------- Vector Utilities ----------
function _mv_len(v) = sqrt(v[0]*v[0] + v[1]*v[1] + v[2]*v[2]);
function _mv_unit(v) = let(l = _mv_len(v)) l > 1e-9 ? v / l : [0, 0, 1];
function _mv_dot(a, b) = a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
function _mv_cross(a, b) = [
    a[1]*b[2] - a[2]*b[1],
    a[2]*b[0] - a[0]*b[2],
    a[0]*b[1] - a[1]*b[0]
];

function _mv_sum(arr, i = 0, acc = 0) =
    i >= len(arr) ? acc : _mv_sum(arr, i + 1, acc + arr[i]);

function _mv_mean_pt(ring) =
    let(n = len(ring))
    [
        _mv_sum([for (p = ring) p[0]]) / n,
        _mv_sum([for (p = ring) p[1]]) / n,
        _mv_sum([for (p = ring) p[2]]) / n
    ];

// Keep indices of consecutive non-duplicate points so radii stay aligned
function _dedupe_indices(pts, eps = 0.05) =
    [for (i = [0 : len(pts) - 1])
        if (i == 0 || _mv_len(pts[i] - pts[i - 1]) > eps) i];

function _tangents(pts) =
    let(n = len(pts))
    [for (i = [0 : n - 1])
        i == 0 ? _mv_unit(pts[1] - pts[0]) :
        i == n - 1 ? _mv_unit(pts[n - 1] - pts[n - 2]) :
        let(
            t0 = _mv_unit(pts[i] - pts[i - 1]),
            t1 = _mv_unit(pts[i + 1] - pts[i]),
            s  = t0 + t1
        )
        _mv_len(s) > 1e-6 ? _mv_unit(s) : t1
    ];

function _frames_rec(ts, i, prev_n, acc) =
    i >= len(ts) ? acc :
    let(
        t   = ts[i],
        p   = prev_n - _mv_dot(prev_n, t) * t,
        n   = _mv_len(p) > 1e-6
                ? _mv_unit(p)
                : _mv_unit(_mv_cross(abs(t[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], t)),
        b   = _mv_cross(t, n),
        nxt = [n, b, t]
    )
    _frames_rec(ts, i + 1, n, concat(acc, [nxt]));

function _bishop_frames(ts) =
    let(
        t0 = ts[0],
        up = abs(t0[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0],
        n0 = _mv_unit(_mv_cross(up, t0)),
        b0 = _mv_cross(t0, n0)
    )
    _frames_rec(ts, 1, n0, [[n0, b0, t0]]);

// ---------- 1. Parallel-Transport Bishop-Frame Tube Sweeper ----------
// radii: scalar radius or list matching len(pts).
// Winding: CW when viewed from outside (strictly 2-manifold in Manifold).
module sweep_tube_var(pts, radii, sides = 24) {
    assert(len(pts) >= 2, "sweep_tube_var requires at least 2 points");
    assert(!is_list(radii) || len(radii) == len(pts),
           "sweep_tube_var: radii list length must match pts length");

    keep = _dedupe_indices(pts);
    clean = [for (idx = keep) pts[idx]];
    r_clean = is_list(radii)
        ? [for (idx = keep) radii[idx]]
        : [for (idx = keep) radii];
    n = len(clean);
    assert(n >= 2, "sweep_tube_var requires at least 2 distinct points");

    ts = _tangents(clean);
    fs = _bishop_frames(ts);

    ring_verts = [
        for (i = [0 : n - 1])
            for (j = [0 : sides - 1])
                let(
                    ang = j * 360 / sides,
                    fr  = fs[i],
                    rad = r_clean[i]
                )
                clean[i] + rad * (cos(ang) * fr[0] + sin(ang) * fr[1])
    ];
    c0_idx = n * sides;
    c1_idx = c0_idx + 1;
    all_verts = concat(ring_verts, [clean[0], clean[n - 1]]);

    // CW-from-outside triangulated side quads
    side_faces = [
        for (i = [0 : n - 2])
            for (j = [0 : sides - 1])
                let(
                    j1 = (j + 1) % sides,
                    a0 = i * sides + j,
                    a1 = i * sides + j1,
                    b0 = (i + 1) * sides + j,
                    b1 = (i + 1) * sides + j1
                )
                each [
                    [a0, b1, a1],
                    [a0, b0, b1]
                ]
    ];

    start_cap = [
        for (j = [0 : sides - 1])
            [c0_idx, j, (j + 1) % sides]
    ];
    end_cap = [
        for (j = [0 : sides - 1])
            let(base = (n - 1) * sides)
            [c1_idx, base + (j + 1) % sides, base + j]
    ];

    polyhedron(
        points = all_verts,
        faces  = concat(side_faces, start_cap, end_cap),
        convexity = 10
    );
}

module sweep_tube(pts, r, sides = 24) {
    sweep_tube_var(pts, r, sides = sides);
}

module sweep_hollow_tube(pts, od, wall, sides = 24) {
    keep = _dedupe_indices(pts);
    clean = [for (idx = keep) pts[idx]];
    t0 = _mv_unit(clean[1] - clean[0]);
    t1 = _mv_unit(clean[len(clean) - 1] - clean[len(clean) - 2]);
    inner_pts = [
        for (i = [0 : len(clean) - 1])
            i == 0 ? clean[0] - t0 * 2 :
            i == len(clean) - 1 ? clean[i] + t1 * 2 :
            clean[i]
    ];
    difference() {
        sweep_tube(clean, od / 2, sides = sides);
        sweep_tube(inner_pts, od / 2 - wall, sides = sides);
    }
}

// Smooth filleted 3D polyline generator (for piping/manifolds/tenders)
function _corner_arc(p_prev, p_curr, p_next, bend_r, arc_steps) =
    let(
        v_in  = p_prev - p_curr,
        v_out = p_next - p_curr,
        l_in  = _mv_len(v_in),
        l_out = _mv_len(v_out),
        u_in  = _mv_unit(v_in),
        u_out = _mv_unit(v_out),
        cos_a = max(-0.9999, min(0.9999, _mv_dot(u_in, u_out))),
        ang   = acos(cos_a),
        straight = (ang > 178 || ang < 2 || l_in < 1e-3 || l_out < 1e-3)
    )
    straight ? [p_curr] :
    let(
        half_a   = ang / 2,
        dist_req = bend_r / tan(half_a),
        max_dist = min(l_in, l_out) * 0.495,
        dist     = min(dist_req, max_dist),
        r_eff    = dist * tan(half_a),
        t1       = p_curr + u_in * dist,
        t2       = p_curr + u_out * dist,
        bis      = _mv_unit(u_in + u_out),
        center   = p_curr + bis * (r_eff / sin(half_a)),
        e1       = t1 - center,
        e2       = t2 - center,
        u1       = _mv_unit(e1),
        w        = _mv_unit(_mv_cross(u1, _mv_unit(e2))),
        u2       = _mv_unit(_mv_cross(w, u1)),
        sweep    = 180 - ang
    )
    [for (k = [0 : arc_steps])
        let(th = k * sweep / arc_steps)
        center + r_eff * (cos(th) * u1 + sin(th) * u2)
    ];

function polyline_filleted_points(pts, bend_r, arc_steps = 12) =
    let(n = len(pts))
    n <= 2 ? pts :
    concat(
        [pts[0]],
        [for (i = [1 : n - 2])
            each _corner_arc(pts[i - 1], pts[i], pts[i + 1], bend_r, arc_steps)
        ],
        [pts[n - 1]]
    );

// ---------- 2. Watertight Multi-Section Faceted Lofted Hull Skin ----------
// rings: list of M >= 2 closed cross-section rings, each with identical N >= 3
//        3D vertices [x, y, z] forming a non-degenerate star-shaped ring.
// Automatically evaluates signed volume and guarantees exact CW-from-outside
// OpenSCAD polyhedron winding regardless of ring ordering or loft direction!
function _signed_vol6(verts, faces) =
    _mv_sum([
        for (f = faces)
            _mv_dot(verts[f[0]], _mv_cross(verts[f[1]], verts[f[2]]))
    ]);

function _flip_faces(faces) =
    [for (f = faces) [f[0], f[2], f[1]]];

module lofted_hull_skin(rings, closed_ends = true) {
    m = len(rings);
    assert(m >= 2, "lofted_hull_skin requires at least 2 cross-section rings");
    k = len(rings[0]);
    assert(k >= 3, "lofted_hull_skin requires at least 3 vertices per ring");
    // Validate constant ring vertex count
    _ring_ok = [for (i = [0 : m - 1])
        assert(len(rings[i]) == k,
               str("lofted_hull_skin: ring ", i, " has ", len(rings[i]), " verts, expected ", k))
        true
    ];

    c0 = _mv_mean_pt(rings[0]);
    c1 = _mv_mean_pt(rings[m - 1]);
    ring_verts = [for (i = [0 : m - 1]) for (j = [0 : k - 1]) rings[i][j]];
    c0_idx = m * k;
    c1_idx = c0_idx + 1;
    all_verts = closed_ends ? concat(ring_verts, [c0, c1]) : ring_verts;
    eval_verts = concat(ring_verts, [c0, c1]);

    side_faces = [
        for (i = [0 : m - 2])
            for (j = [0 : k - 1])
                let(
                    j1 = (j + 1) % k,
                    a0 = i * k + j,
                    a1 = i * k + j1,
                    b0 = (i + 1) * k + j,
                    b1 = (i + 1) * k + j1
                )
                each [
                    [a0, b1, a1],
                    [a0, b0, b1]
                ]
    ];

    start_cap = [
        for (j = [0 : k - 1])
            [c0_idx, j, (j + 1) % k]
    ];
    end_cap = [
        for (j = [0 : k - 1])
            let(base = (m - 1) * k)
            [c1_idx, base + (j + 1) % k, base + j]
    ];

    closed_faces = concat(side_faces, start_cap, end_cap);
    // In OpenSCAD polyhedron(), CW-from-outside faces yield strictly NEGATIVE
    // dot(v0, cross(v1, v2)) signed volume sum (Manifold flips to +volume STL).
    sv6 = _signed_vol6(eval_verts, closed_faces);
    assert(abs(sv6) > 1e-6, "lofted_hull_skin: degenerate zero-volume loft");
    need_flip = sv6 > 0;

    raw_out = closed_ends ? closed_faces : side_faces;
    out_faces = need_flip ? _flip_faces(raw_out) : raw_out;

    polyhedron(
        points = all_verts,
        faces  = out_faces,
        convexity = 10
    );
}

// ---------- 3. Bolted Flange & O-Ring Gland Helpers ----------
// Flange rests on Z = 0..thick, centered on Z axis.
module bolted_flange(od, id, thick, bolt_count, bolt_pcd, bolt_d, cbore_d = 0, cbore_h = 0, start_ang = 0) {
    assert(od > id && id >= 0, "bolted_flange: od must exceed id >= 0");
    assert(thick > 0, "bolted_flange: thick must be > 0");
    assert(bolt_pcd + bolt_d < od, "bolted_flange: bolt holes break outer rim");
    assert(id == 0 || bolt_pcd - bolt_d > id, "bolted_flange: bolt holes break inner bore");

    difference() {
        cylinder(d = od, h = thick);
        if (id > 0) {
            translate([0, 0, -0.2])
                cylinder(d = id, h = thick + 0.4);
        }
        for (i = [0 : bolt_count - 1]) {
            ang = start_ang + i * 360 / bolt_count;
            rotate([0, 0, ang])
                translate([bolt_pcd / 2, 0, 0]) {
                    translate([0, 0, -0.2])
                        cylinder(d = bolt_d, h = thick + 0.4);
                    if (cbore_d > bolt_d && cbore_h > 0) {
                        translate([0, 0, thick - cbore_h])
                            cylinder(d = cbore_d, h = cbore_h + 0.25);
                    }
                }
        }
    }
}

// Subtractive O-ring gland volume spanning Z = 0 .. (groove_d + extend_z).
// Position at Z = face_z - groove_d inside difference() to cut a clean face seal.
module oring_groove(mean_d, groove_w, groove_d, extend_z = 0.05) {
    assert(mean_d > groove_w && groove_w > 0 && groove_d > 0,
           "oring_groove: invalid groove dimensions");
    difference() {
        cylinder(d = mean_d + groove_w, h = groove_d + extend_z);
        translate([0, 0, -0.1])
            cylinder(d = mean_d - groove_w, h = groove_d + extend_z + 0.2);
    }
}

// ---------- 4. Hardware-Skill-Codesign M3 Boss (>= 2.2 mm Ligament) ----------
// Resting on Z = 0..h. When cbore=true, counterbore sits on TOP face (0% overhang)
// and boss OD automatically widens if needed to guarantee >= 2.2 mm wall ligament.
module m3_boss(h, od = 8.0, is_pilot = false, cbore = false) {
    hole_d = is_pilot ? PRINT_M3_PILOT_D : PRINT_M3_CLEAR_D;
    min_od = hole_d + 2 * PRINT_MIN_LIGAMENT;
    eff_od = cbore ? max(od, PRINT_M3_CBORE_D + 2 * PRINT_MIN_LIGAMENT) : od;
    assert(eff_od >= min_od - 1e-6,
           str("m3_boss: od ", eff_od, " violates >= ", PRINT_MIN_LIGAMENT,
               " mm ligament (min ", min_od, " mm)"));
    assert(!cbore || h >= PRINT_M3_CBORE_H + 2.0,
           str("m3_boss: height ", h, " too shallow for M3 counterbore"));

    difference() {
        cylinder(d = eff_od, h = h, $fn = 36);
        m3_hole_cut(h, is_pilot = is_pilot, cbore = cbore);
    }
}

// Subtractive M3 bore + optional top-face counterbore for boolean cut through plates
module m3_hole_cut(h, is_pilot = false, cbore = false, eps = 0.2) {
    hole_d = is_pilot ? PRINT_M3_PILOT_D : PRINT_M3_CLEAR_D;
    translate([0, 0, -eps])
        cylinder(d = hole_d, h = h + 2 * eps, $fn = 32);
    if (cbore) {
        translate([0, 0, h - PRINT_M3_CBORE_H])
            cylinder(d = PRINT_M3_CBORE_D, h = PRINT_M3_CBORE_H + eps, $fn = 36);
    }
}

// ---------- 5. Gravity-Safe Snap-Catch Arm (<= 45 deg Lead-In Ramp) ----------
// Prints flat on Z = 0..w (0% overhang; layers run along beam axis for max flex).
// Root at X = 0, cantilever beam along +X to X = len, catch tooth protrudes +Y
// by tooth_h with <= 40 deg insertion lead-in ramp and 75 deg retention shoulder.
module snap_catch_arm(w, len, thick, tooth_h = SNAP_TOOTH_H) {
    assert(w > 0 && len >= 6 && thick >= 1.2 && tooth_h > 0,
           "snap_catch_arm: invalid cantilever parameters");
    ramp_l     = max(tooth_h * 1.35, 1.2);      // atan(1 / 1.35) = 36.5 deg <= 45 deg
    crest_l    = max(0.8, tooth_h * 0.8);
    shoulder_l = tooth_h * 0.25;                // Steep gravity-safe catch (~76 deg)
    x_tip      = len;
    x_crest_hi = x_tip - ramp_l;
    x_crest_lo = x_crest_hi - crest_l;
    x_shldr    = x_crest_lo - shoulder_l;
    assert(x_shldr > 2.0, "snap_catch_arm: len too short for tooth geometry");

    linear_extrude(height = w, convexity = 4)
        polygon(points = [
            [0, 0],
            [x_tip, 0],
            [x_tip, thick],
            [x_crest_hi, thick + tooth_h],
            [x_crest_lo, thick + tooth_h],
            [x_shldr, thick],
            [0, thick]
        ]);
}

// ---------- 6. Recessed Bed-Face Engraved ID (NEVER Raised) ----------
// Subtract from Z = 0 face inside difference(). Mirrored in X so text reads
// left-to-right when flipped off the build plate.
module engraved_id(txt, size = 5, depth = PRINT_ENGRAVE_D) {
    assert(depth > 0 && depth <= 1.2, "engraved_id: depth should be 0.2..1.2 mm");
    translate([0, 0, -0.05])
        linear_extrude(height = depth + 0.05, convexity = 6)
            mirror([1, 0, 0])
                text(
                    txt,
                    size = size,
                    font = "Liberation Sans:style=Bold",
                    halign = "center",
                    valign = "center",
                    spacing = 1.04
                );
}

// ---------- 7. ISO 1161 Corner Casting & Chamfered Box Helpers ----------
// Centered in X/Y, resting flat on Z = 0. Full-scale 178 x 162 x 118 mm.
module iso_corner_casting(scale_f = 1) {
    L = ISO_CORNER_L * scale_f;
    W = ISO_CORNER_W * scale_f;
    H = ISO_CORNER_H * scale_f;
    wall = 20 * scale_f;

    difference() {
        chamfered_box([L, W, H], ch = 4 * scale_f, center = false);
        // Internal hollow cavity
        translate([wall, wall, wall])
            cube([L - 2 * wall, W - 2 * wall, H - 2 * wall]);
        // Top & bottom stadium twistlock slots (124.5 x 63.5 mm along X)
        translate([L / 2, W / 2, -1 * scale_f])
            linear_extrude(height = H + 2 * scale_f)
                hull() {
                    translate([-(124.5 - 63.5) / 2 * scale_f, 0])
                        circle(d = 63.5 * scale_f, $fn = 24);
                    translate([+(124.5 - 63.5) / 2 * scale_f, 0])
                        circle(d = 63.5 * scale_f, $fn = 24);
                }
        // Side wall stadium slot (124 x 63.5 mm through Y faces)
        translate([L / 2, -1 * scale_f, H / 2])
            rotate([-90, 0, 0])
                linear_extrude(height = W + 2 * scale_f)
                    hull() {
                        translate([-(124 - 63.5) / 2 * scale_f, 0])
                            circle(d = 63.5 * scale_f, $fn = 24);
                        translate([+(124 - 63.5) / 2 * scale_f, 0])
                            circle(d = 63.5 * scale_f, $fn = 24);
                    }
        // End wall aperture (76 x 51 mm through X faces)
        translate([-1 * scale_f, W / 2, H / 2])
            rotate([0, 90, 0])
                linear_extrude(height = L + 2 * scale_f)
                    hull() {
                        translate([0, -(76 - 51) / 2 * scale_f])
                            circle(d = 51 * scale_f, $fn = 24);
                        translate([0, +(76 - 51) / 2 * scale_f])
                            circle(d = 51 * scale_f, $fn = 24);
                    }
    }
}

// 45-degree chamfered box on all 12 edges (fast, watertight, <=45 deg printable)
module chamfered_box(size, ch = 1.0, center = false) {
    v = is_list(size) ? size : [size, size, size];
    sx = v[0];
    sy = v[1];
    sz = v[2];
    c  = min(ch, min(sx, min(sy, sz)) * 0.45);
    off = center ? [0, 0, 0] : [sx / 2, sy / 2, sz / 2];

    translate(off) {
        if (c <= 1e-4) {
            cube([sx, sy, sz], center = true);
        } else {
            hull() {
                cube([sx - 2 * c, sy - 2 * c, sz], center = true);
                cube([sx - 2 * c, sy, sz - 2 * c], center = true);
                cube([sx, sy - 2 * c, sz - 2 * c], center = true);
            }
        }
    }
}

// ---------- Standalone Manifold Self-Test Preview ----------
if (is_undef(__F2F_INCLUDED__)) {
    // 1) Bishop-frame variable-radius tube
    _p = polyline_filleted_points([[0, 0, 0], [0, 0, 40], [35, 0, 40]], bend_r = 12, arc_steps = 8);
    sweep_tube_var(_p, [for (i = [0 : len(_p) - 1]) 4 + 2 * i / max(1, len(_p) - 1)], sides = 20);

    // 2) Multi-section stealth hull loft test
    translate([60, 0, 0])
        lofted_hull_skin([
            [[-20, -6, 0], [20, -6, 0], [25, 0, 0], [20, 6, 0], [-20, 6, 0]],
            [[-22, -10, 12], [22, -10, 12], [30, 0, 12], [22, 10, 12], [-22, 10, 12]],
            [[-18, -7, 22], [18, -7, 22], [24, 0, 22], [18, 7, 22], [-18, 7, 22]]
        ]);

    // 3) Bolted flange + O-ring groove + M3 boss + snap arm
    translate([115, 0, 0])
        difference() {
            bolted_flange(od = 40, id = 16, thick = 6, bolt_count = 4, bolt_pcd = 30, bolt_d = 3.4);
            translate([0, 0, 6 - 1.5])
                oring_groove(mean_d = 22, groove_w = 2.0, groove_d = 1.5);
        }
    translate([150, 0, 0]) m3_boss(h = 8, od = 8.4, is_pilot = false, cbore = true);
    translate([165, 0, 0]) snap_catch_arm(w = 6, len = 14, thick = 2.0, tooth_h = SNAP_TOOTH_H);
}
