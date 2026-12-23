import type { ScadAssetMeta, ScadInspectAssetId, VesselId } from './types';

export type { ScadAssetMeta };

export function scadAssetUrl(relPath: string): string {
  const rawBase =
    typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL
      ? import.meta.env.BASE_URL
      : '/';
  const base = rawBase.replace(/\/+$/, '/');
  const clean = relPath.replace(/^\/+/, '');
  return `${base}scad/${clean}`;
}

export const SCAD_ASSETS: Record<ScadInspectAssetId, ScadAssetMeta> = {
  turtle: {
    id: 'turtle',
    label: 'Turtle Grand Mothership (OpenSCAD Cutaway)',
    shortLabel: 'Turtle',
    category: 'fleet',
    stlPath: 'models/turtle_cutaway.stl',
    renderPath: 'renders/02_turtle_cutaway.png',
    scaleMode: 'vessel_mm_to_m',
    scaleLabel: '1:1 Full-Scale Cutaway',
    dimensionsMm: '48,000 × 23,800 × 18,600 mm (incl. Bridge & Mast)',
    description:
      'Manifold OpenSCAD cutaway of the 48.0m flow-through twin-Mother carrier with 2.8m precast rings, ISO 1161 cargo well, Captain’s Deck, and 12× Rim Drive POD 75.0 thrusters.',
  },
  mother: {
    id: 'mother',
    label: 'Mother SWATH Carrier (OpenSCAD Cutaway)',
    shortLabel: 'Mother',
    category: 'fleet',
    stlPath: 'models/mother_cutaway.stl',
    renderPath: 'renders/03_mother_swath_cutaway.png',
    scaleMode: 'vessel_mm_to_m',
    scaleLabel: '1:1 Full-Scale Cutaway',
    dimensionsMm: '17,400 × 7,600 × 5,450 mm',
    description:
      'Manifold OpenSCAD cutaway of the 17.4m SWATH dual-daughter carrier showing ventral moonpool sliding pocket doors, upper enclosed hangar, and 4× Rim Drive POD 50.0 units.',
  },
  daughter_u: {
    id: 'daughter_u',
    label: 'Daughter-U Autonomous Drone (OpenSCAD Cutaway)',
    shortLabel: 'Daughter-U',
    category: 'fleet',
    stlPath: 'models/daughter_u_cutaway.stl',
    renderPath: 'renders/04_daughter_u_cutaway.png',
    scaleMode: 'vessel_mm_to_m',
    scaleLabel: '1:1 Full-Scale Cutaway',
    dimensionsMm: '4,800 × 1,750 × 1,180 mm',
    description:
      'Manifold OpenSCAD cutaway of the 4.80m uncrewed submersible showing boolean-cut dorsal/ventral bays, bolted coaming rings, Ø480mm autonomy core, HPA bottle, and stern POD 50.0.',
  },
  daughter_c: {
    id: 'daughter_c',
    label: 'Daughter-C 4P SCUBA Wet-Sub (OpenSCAD Cutaway)',
    shortLabel: 'Daughter-C',
    category: 'fleet',
    stlPath: 'models/daughter_c_cutaway.stl',
    renderPath: 'renders/05_daughter_c_scuba_cutaway.png',
    scaleMode: 'vessel_mm_to_m',
    scaleLabel: '1:1 Full-Scale Cutaway',
    dimensionsMm: '5,750 × 2,160 × 1,720 mm',
    description:
      'Manifold OpenSCAD cutaway of the 5.75m wet-sub exposing 4 diver seats, 4× 300-bar SCUBA cylinders with swept hoses, 720×620mm internal floor hatch, and twin stern POD 50.0s.',
  },
  factory: {
    id: 'factory',
    label: 'Coastal Giga-Yard Station 1 & 4 Lock (OpenSCAD Cutaway)',
    shortLabel: 'Giga-Yard',
    category: 'fleet',
    stlPath: 'models/gigayard_cutaway.stl',
    renderPath: 'renders/08_gigayard_station4_lock.png',
    scaleMode: 'vessel_mm_to_m',
    scaleLabel: '1:1 Architectural Cutaway',
    dimensionsMm: '56,000 × 26,800 × 11,500 mm Stepped Test Lock',
    description:
      'Manifold OpenSCAD architectural cutaway of Giga-Yard v2 Station 1 precast ring mold paired with Station 4 stepped open-top flood test lock and 6× Flygt PL 7101 column pumps.',
  },
  ec3_brick: {
    id: 'ec3_brick',
    label: 'ec³ Structural Battery Brick (1:5 Cutaway)',
    shortLabel: 'ec³ Brick',
    category: 'detail_part',
    stlPath: 'models/ec3_brick_cutaway.stl',
    renderPath: 'renders/06_ec3_battery_brick_cutaway.png',
    scaleMode: 'turntable_fit',
    turntableTargetSpanM: 4.0,
    scaleLabel: '0.10 m³ Module (1:5 Printable Cutaway)',
    dimensionsMm: '500 × 400 × 500 mm full (107 × 80 × 100 mm @ 1:5)',
    description:
      'Standardized 0.10 m³ interdigitated carbon-cement structural battery brick showing LC³ armor shell, dielectric liner, copper/tin-copper collector tabs, shear webs, BFRP tendon ducts, and interlocking dovetail shear key.',
  },
  rim_drive_pod: {
    id: 'rim_drive_pod',
    label: 'Rim Drive POD 75.0 Cartridge Thruster',
    shortLabel: 'POD 75',
    category: 'detail_part',
    stlPath: 'models/rim_drive_pod75.stl',
    renderPath: 'renders/07_rim_drive_pod75_detail.png',
    scaleMode: 'turntable_fit',
    turntableTargetSpanM: 4.0,
    scaleLabel: 'Full-Scale COTS Thruster Detail',
    dimensionsMm: 'Ø470 × 315 mm Shroud · PCD 520 mm 4-Bolt Flange',
    description:
      'Detailed Rim Drive Technology POD 75.0 hubless rim-driven thruster featuring hydrodynamic Kort nozzle, epoxy-potted stator, 5-blade skewed hubless rotor, 4-bolt O-ring cartridge flange, zinc anodes, and IP68 HV cooling gland.',
  },
  test_coupon: {
    id: 'test_coupon',
    label: 'Gate-0a Tolerance Calibration Test Coupon (F2F-C1)',
    shortLabel: 'Test Coupon',
    category: 'detail_part',
    stlPath: 'models/test_coupon.stl',
    renderPath: 'renders/10_test_coupon_closeup.png',
    scaleMode: 'turntable_fit',
    turntableTargetSpanM: 4.0,
    scaleLabel: '1:1 Print First (~8g / 15 min)',
    dimensionsMm: '74.0 × 46.0 × 10.0 mm · Z=0 Flat Bed',
    description:
      'Gate-0a dry-fit coupon verifying M3×12 clearance/pilot holes (>=2.2mm ligaments), MG90S servo pocket, keyed horn recess, XY-flex snap catch tooth, cartridge socket, and ec³ dovetail slip fit before printing full hulls.',
  },
};

export interface ScadRenderGalleryItem {
  id: string;
  title: string;
  subtitle: string;
  relPath: string;
  assetId?: ScadInspectAssetId;
}

export const SCAD_RENDER_GALLERY: ScadRenderGalleryItem[] = [
  {
    id: '01_fleet_hero',
    title: '01 · Full F2F Fleet Hero Assembly',
    subtitle: 'Turtle, Mother, Daughter-U, Daughter-C & Giga-Yard scale overview',
    relPath: 'renders/01_fleet_hero.png',
  },
  {
    id: '02_turtle_cutaway',
    title: '02 · Turtle Grand Mothership Cutaway',
    subtitle: '48.0m twin well-decks, precast rings, ISO well & Captain’s Deck',
    relPath: 'renders/02_turtle_cutaway.png',
    assetId: 'turtle',
  },
  {
    id: '03_mother_swath_cutaway',
    title: '03 · Mother SWATH Carrier Cutaway',
    subtitle: '17.4m ventral moonpool, sliding doors & upper Daughter-C hangar',
    relPath: 'renders/03_mother_swath_cutaway.png',
    assetId: 'mother',
  },
  {
    id: '04_daughter_u_cutaway',
    title: '04 · Daughter-U Drone Cutaway',
    subtitle: '4.80m dorsal/ventral bays, Ø480mm core, HPA & stern POD 50',
    relPath: 'renders/04_daughter_u_cutaway.png',
    assetId: 'daughter_u',
  },
  {
    id: '05_daughter_c_scuba_cutaway',
    title: '05 · Daughter-C 4P SCUBA Cutaway',
    subtitle: '5.75m wet-sub cabin, 4× 300-bar SCUBA tanks & internal floor hatch',
    relPath: 'renders/05_daughter_c_scuba_cutaway.png',
    assetId: 'daughter_c',
  },
  {
    id: '06_ec3_battery_brick_cutaway',
    title: '06 · ec³ Structural Battery Brick (0.10 m³)',
    subtitle: 'Interdigitated electrodes, shear webs, BFRP ducts & dovetail key',
    relPath: 'renders/06_ec3_battery_brick_cutaway.png',
    assetId: 'ec3_brick',
  },
  {
    id: '07_rim_drive_pod75_detail',
    title: '07 · Rim Drive POD 75.0 Detail',
    subtitle: 'Kort nozzle, potted stator, 5-blade hubless skew rotor & 4-bolt flange',
    relPath: 'renders/07_rim_drive_pod75_detail.png',
    assetId: 'rim_drive_pod',
  },
  {
    id: '08_gigayard_station4_lock',
    title: '08 · Coastal Giga-Yard Station 1 & 4 Lock',
    subtitle: '2.8m ring mold + stepped test lock with 6× Flygt PL 7101 pumps',
    relPath: 'renders/08_gigayard_station4_lock.png',
    assetId: 'factory',
  },
  {
    id: '09_print_plates_overview',
    title: '09 · Flat-Bed Z=0 Print Plates Overview',
    subtitle: 'Supports-OFF modular plates (<=220mm bed, <=3.5% overhang)',
    relPath: 'renders/09_print_plates_overview.png',
  },
  {
    id: '10_test_coupon_closeup',
    title: '10 · Gate-0a Calibration Coupon (F2F-C1)',
    subtitle: '74×46×10mm tolerance gauge for M3, MG90S, snap tooth & dovetail',
    relPath: 'renders/10_test_coupon_closeup.png',
    assetId: 'test_coupon',
  },
];

export interface ScadManualSheet {
  id: string;
  sheetNumber: number;
  title: string;
  subtitle: string;
  relPath: string;
}

export const SCAD_MANUAL_SHEETS: ScadManualSheet[] = [
  {
    id: 'sheet_1',
    sheetNumber: 1,
    title: 'Sheet 1/2 · Prep, Gate-0a Coupon & Hull Assembly',
    subtitle: 'Steps 1–3: Test coupon dry-fit, flat-bed parts check & M3×12 hull/ec³ brick join',
    relPath: 'manuals/ikea_sheet_1_prep_and_hull.png',
  },
  {
    id: 'sheet_2',
    sheetNumber: 2,
    title: 'Sheet 2/2 · Actuators, Wiring & Safe First Boot',
    subtitle: 'Steps 4–6: T200/2212 swap cradle, PCA9685 3.3V contract, multimeter gate & thermal check',
    relPath: 'manuals/ikea_sheet_2_actuators_and_test.png',
  },
];

export interface ScadDownloadItem {
  id: string;
  label: string;
  badge: string;
  relPath: string;
  filename: string;
  description: string;
}

export const SCAD_BUILD_PACK_DOWNLOADS: ScadDownloadItem[] = [
  {
    id: 'test_coupon_stl',
    label: 'Gate-0a Test Coupon',
    badge: 'STL · ~8g',
    relPath: 'models/test_coupon.stl',
    filename: 'test_coupon.stl',
    description: 'Print first (~15 min) to verify M3 slip, MG90S pocket, snap tooth & dovetail.',
  },
  {
    id: 'ec3_brick_stl',
    label: 'ec³ Battery Brick (1:5)',
    badge: 'STL',
    relPath: 'models/ec3_brick_cutaway.stl',
    filename: 'ec3_brick_cutaway.stl',
    description: 'Standardized 0.10 m³ structural battery brick cutaway with dovetail tongue.',
  },
  {
    id: 'rim_drive_pod_stl',
    label: 'Rim Drive POD 75.0',
    badge: 'STL',
    relPath: 'models/rim_drive_pod75.stl',
    filename: 'rim_drive_pod75.stl',
    description: 'Detailed hubless Kort-nozzle rim thruster cartridge assembly.',
  },
  {
    id: 'cradle_t200_stl',
    label: 'T200 Swap Cradle (1:12)',
    badge: 'STL · <11g',
    relPath: 'models/cradle_t200_print.stl',
    filename: 'cradle_t200_print.stl',
    description: 'Flat-bed supports-OFF modular stern swap pod for BlueRobotics T200.',
  },
  {
    id: 'cradle_2212_stl',
    label: '2212 Swap Cradle (1:12)',
    badge: 'STL · <11g',
    relPath: 'models/cradle_2212_print.stl',
    filename: 'cradle_2212_print.stl',
    description: 'Flat-bed supports-OFF modular stern swap pod for budget 2212 1000KV motor.',
  },
  {
    id: 'fleet_hero_3mf',
    label: 'Colored Fleet Hero Pack',
    badge: '3MF',
    relPath: 'models/f2f_fleet_hero.3mf',
    filename: 'f2f_fleet_hero.3mf',
    description: 'Multi-part colored OpenSCAD 3MF assembly of the F2F naval fleet.',
  },
  {
    id: 'parts_manifest_json',
    label: 'Gate-0 COTS Manifest',
    badge: 'JSON',
    relPath: 'parts_manifest.json',
    filename: 'parts_manifest.json',
    description: 'Full-scale + 1:12 BOM, drop-in alternatives, netlist & <15g repair map.',
  },
  {
    id: 'codesign_audit_json',
    label: 'Co-Design Audit Report',
    badge: 'JSON',
    relPath: 'codesign_audit.json',
    filename: 'codesign_audit.json',
    description: 'Manifold3D/Trimesh printability, ligament, driver-sweep & ROM collision audit.',
  },
  {
    id: 'erc_report_json',
    label: 'Ngspice ERC Report',
    badge: 'JSON',
    relPath: 'erc_report.json',
    filename: 'erc_report.json',
    description: 'Electrical Rules Check + 15ms stall transient voltage droop measurements.',
  },
  {
    id: 'print_readme_txt',
    label: 'Print & Build README',
    badge: 'TXT',
    relPath: 'PRINT_AND_BUILD_README.txt',
    filename: 'PRINT_AND_BUILD_README.txt',
    description: 'Printer-agnostic slicer settings, Gates 0a–0f checklist & snug-stop rules.',
  },
  {
    id: 'ikea_sheet_1',
    label: 'IKEA Manual Sheet 1/2',
    badge: 'PNG',
    relPath: 'manuals/ikea_sheet_1_prep_and_hull.png',
    filename: 'ikea_sheet_1_prep_and_hull.png',
    description: 'Visual assembly Steps 1–3: coupon calibration, plate layout & hull join.',
  },
  {
    id: 'ikea_sheet_2',
    label: 'IKEA Manual Sheet 2/2',
    badge: 'PNG',
    relPath: 'manuals/ikea_sheet_2_actuators_and_test.png',
    filename: 'ikea_sheet_2_actuators_and_test.png',
    description: 'Visual assembly Steps 4–6: swap pods, 3.3V wiring gate & thermal sign-off.',
  },
];

export const SCAD_DATA_URLS = {
  codesignAudit: scadAssetUrl('codesign_audit.json'),
  partsManifest: scadAssetUrl('parts_manifest.json'),
  ercReport: scadAssetUrl('erc_report.json'),
  readmeTxt: scadAssetUrl('PRINT_AND_BUILD_README.txt'),
  fleetHero3mf: scadAssetUrl('models/f2f_fleet_hero.3mf'),
} as const;

export function getActiveVesselScadDownload(vesselId: VesselId): ScadDownloadItem {
  const meta = SCAD_ASSETS[vesselId];
  const filename = meta.stlPath.split('/').pop() ?? `${vesselId}_cutaway.stl`;
  return {
    id: `active_${vesselId}_stl`,
    label: `${meta.shortLabel} Cutaway STL`,
    badge: 'ACTIVE STL',
    relPath: meta.stlPath,
    filename,
    description: meta.description,
  };
}
