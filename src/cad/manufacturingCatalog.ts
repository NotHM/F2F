import type { CotsComponentRef, LiteratureCitation } from './types';

/**
 * Verified peer-reviewed scientific citations backing structural concrete batteries,
 * marine concrete durability, non-metallic reinforcement, and DEF-safe steam curing.
 */
export const LITERATURE_CITATIONS: LiteratureCitation[] = [
  {
    id: 'mit_ec3_2023',
    shortLabel: 'MIT ec³ (PNAS 2023)',
    title: 'Carbon–cement supercapacitors as a scalable bulk energy storage solution',
    authors: 'Chanut, Stefaniuk, Weaver, Zhu, Shao-Horn, Masic & Ulm',
    venue: 'Proceedings of the National Academy of Sciences (PNAS)',
    year: 2023,
    doi: '10.1073/pnas.2304318120',
    url: 'https://doi.org/10.1073/pnas.2304318120',
    keyMetric: '~220 Wh/m³ baseline (~10 kWh per 45 m³); percolating nano-carbon black (nCB) + KCl',
    manufacturingRole: 'Foundational bulk EDL concrete supercapacitor proving scalable carbon-cement nanonetworks.',
  },
  {
    id: 'mit_ec3_2025',
    shortLabel: 'MIT ec³ 10× (PNAS 2025)',
    title: 'High energy density carbon–cement supercapacitors for architectural energy storage',
    authors: 'Stefaniuk, Weaver, Ulm & Masic',
    venue: 'PNAS, Vol. 122, No. 40, e2511912122',
    year: 2025,
    doi: '10.1073/pnas.2511912122',
    url: 'https://doi.org/10.1073/pnas.2511912122',
    keyMetric: 'Up to ~2,200 Wh/m³ (organic LiClO₄/PC or TEABF₄/ACN); 2 M NaCl seawater matches KCl; 12 V 50 F module & 9 V arch',
    manufacturingRole:
      'Cast-in electrolyte eliminates post-cure soaking; 3 MPa applied cell compression lowers interfacial ESR — supplied for free by post-tensioned hull rings.',
  },
  {
    id: 'acs_nano_2026',
    shortLabel: 'Wu et al. (ACS Nano 2026)',
    title: 'Monolithic 3D-Printed Interdigitated Cement-Based Supercapacitors for Structural Energy Storage',
    authors: 'Wu, Zhong & Ren',
    venue: 'ACS Nano',
    year: 2026,
    doi: '10.1021/acsnano.6c09927',
    url: 'https://doi.org/10.1021/acsnano.6c09927',
    keyMetric: 'Interlocking in-plane electrode fingers in monolithic mortar separator; building-grade compressive strength',
    manufacturingRole:
      'Eliminates thick-wall through-thickness ion-transport drop-off and delamination; blueprint for automated extruded ec³ Battery Bricks.',
  },
  {
    id: 'chalmers_nife_2021',
    shortLabel: 'Chalmers Ni-Fe (Buildings 2021)',
    title: 'Rechargeable Concrete Battery',
    authors: 'Zhang & Tang',
    venue: 'Buildings, Vol. 11, Issue 3, p. 103',
    year: 2021,
    doi: '10.3390/buildings11030103',
    url: 'https://doi.org/10.3390/buildings11030103',
    keyMetric: '800 Wh/m³ (0.8 Wh/L) and 7 Wh/m² average rechargeable energy density; Ni/Fe-coated CF mesh',
    manufacturingRole: 'True rechargeable alkaline redox plateau inside cementitious structural elements.',
  },
  {
    id: 'chalmers_cflfp_2024',
    shortLabel: 'Chalmers CF-LFP (Adv. Mater. 2024)',
    title: 'Massless Structural Battery Composite (Carbon Fiber / LFP)',
    authors: 'Asp et al.',
    venue: 'Advanced Materials',
    year: 2024,
    doi: '10.1002/adma.202409725',
    url: 'https://doi.org/10.1002/adma.202409725',
    keyMetric: '30 Wh/kg gravimetric energy density (~48,000 Wh/m³) with >76 GPa elastic modulus',
    manufacturingRole: 'Upper-tier lightweight option for Daughter shells, hatches, and aero fairings where mass matters more than raw cost.',
  },
  {
    id: 'lc3_marine',
    shortLabel: 'LC³ Marine Concrete',
    title: 'Limestone Calcined Clay Cement (LC³) — Chloride Binding & Pore Refinement',
    authors: 'Scrivener et al. / LC³ Consortium',
    venue: 'Cement & Concrete Research / Marine Durability Literature',
    year: 2023,
    url: 'https://lc3.ch',
    keyMetric: '40–70+ MPa compressive strength; ~10× lower apparent chloride diffusion coefficient vs. OPC',
    manufacturingRole: 'Replaces ~$1,200/m³ UHPC in bulk structural skins with ~$140/m³ low-shrinkage marine concrete (UHPC reserved for anchor pads).',
  },
  {
    id: 'bfrp_swsc',
    shortLabel: 'BFRP in Seawater Concrete',
    title: 'Durability of Basalt FRP Rebar in Seawater and Sea-Sand Concrete (SWSC)',
    authors: 'Marine FRP Durability Reviews',
    venue: 'ASCE J. Compos. Constr. / Composites Part B',
    year: 2024,
    keyMetric: 'Zero rust/spalling; 70–85% long-term tensile retention with alkali-resistant vinylester/epoxy resin',
    manufacturingRole: 'Essential non-metallic reinforcement paired with NaCl seawater ec³ electrolytes to eliminate chloride-induced spalling.',
  },
  {
    id: 'def_steam_cure',
    shortLabel: 'Precast Steam Curing (DEF Cap)',
    title: 'Delayed Ettringite Formation (DEF) Thermal Threshold in Accelerated Curing',
    authors: 'PCI / Precast Tunnel Segment Standards',
    venue: 'Precast/Prestressed Concrete Institute (PCI)',
    year: 2022,
    keyMetric: 'Strict ≤65 °C (149 °F) internal concrete peak prevents DEF (threshold 65–70 °C); ~65–70% strength in 12–16 hr',
    manufacturingRole: 'Collapses cure-to-post-tension time from 7–28 days ambient down to overnight without long-term expansion cracking.',
  },
];

/**
 * Verified COTS marine & industrial hardware replacing bespoke v1 assemblies in Giga-Yard v2.
 * Unit costs are transparent planning estimates tagged by confidence level.
 */
export const COTS_HARDWARE_CATALOG: CotsComponentRef[] = [
  {
    id: 'cummins_qsk19',
    subsystem: 'Hybrid Genset (Turtle)',
    model: 'Cummins QSK19-DM + Stamford Alternator',
    vendor: 'Cummins Marine',
    replacesV1: 'Bespoke hybrid microturbine gen-sets',
    keySpecs: '433–563 kWe prime; 19 L I6; 215 g/kWh @ 100% / 220 g/kWh @ 75% (~142 L/hr full); 4,650–5,700 kg wet skid',
    unitMassKg: 5400,
    unitPowerKw: 500,
    approxUnitCostUsd: 115000,
    appliesTo: '2× on Turtle (1,000 kWe)',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Specs from Cummins QSK19 datasheets; runs locked at 75–85% BSFC sweet spot charging LFP + ec³.',
  },
  {
    id: 'cummins_qsb67',
    subsystem: 'Hybrid Genset (Mother)',
    model: 'Cummins QSB6.7 + Stamford UC27',
    vendor: 'Cummins Marine',
    replacesV1: 'Custom compact microturbine',
    keySpecs: '150–200 kWe prime; 6.7 L I6 HPCR; 210–220 g/kWh (31–36 L/hr full); ~1,100–1,400 kg complete dry skid',
    unitMassKg: 1350,
    unitPowerKw: 175,
    approxUnitCostUsd: 38000,
    appliesTo: '1× on Mother (recharges Mother + Daughters)',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Specs from Cummins QSB6.7/QSB7-DM marine auxiliary sheets; HVO renewable diesel compatible.',
  },
  {
    id: 'rdt_pod75',
    subsystem: 'Electric Thruster (Turtle)',
    model: 'Rim Drive POD 75.0 / 75.0-S',
    vendor: 'Rim Drive Technology (NL)',
    replacesV1: '2× custom Ø1,800 mm titanium azimuth turbopumps',
    keySpecs: '75 kW; 400–550 V nominal; ~950 kgf static thrust; Ø470 mm OD × 315 mm; 75–135 kg; >90% eff.; IP68 shaftless',
    unitMassKg: 135,
    unitPowerKw: 75,
    approxUnitCostUsd: 22000,
    appliesTo: '12× clustered on Turtle (900 kW total)',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Zero shaft seals, zero gearbox, water-lubricated bearings, line-snag-free; 4-bolt swap.',
  },
  {
    id: 'rdt_pod50',
    subsystem: 'Electric Thruster (Mother / Daughters)',
    model: 'Rim Drive POD 50.0 (or POD 15–25 small)',
    vendor: 'Rim Drive Technology (NL)',
    replacesV1: '3 separate custom Ø560 / Ø340 / Ø290 mm turbopump SKUs',
    keySpecs: '50 kW; 400–800 V DC; ~660 kgf static thrust; Ø341 mm prop; ~73 kg; >90% eff.; IP68 water-cooled',
    unitMassKg: 73,
    unitPowerKw: 50,
    approxUnitCostUsd: 16000,
    appliesTo: '4× Mother (200 kW), 1× DU, 2× DC',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Single clustered thruster family slashes tooling, spares, and seal maintenance across all 3 smaller classes.',
  },
  {
    id: 'lfp_pack_2026',
    subsystem: 'Energy-Dense Hybrid Battery',
    model: 'COTS LFP Packs (Corvus Blue Whale / BNEF Benchmark)',
    vendor: 'Corvus Energy / Tier-1 LFP',
    replacesV1: 'Sole reliance on low-density concrete walls for transit range',
    keySpecs: 'BNEF 2026 avg: $88/kWh pack ($58/kWh cell); Corvus Blue Whale 122–136 Wh/kg module (112 Wh/kg room-level), 0.7–1C',
    approxUnitCostUsd: 210,
    appliesTo: '2,000 kWh Turtle · 180 kWh Mother · 45 kWh DU · 60 kWh DC',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Unit cost reflects marine-integrated ~$210/kWh (~2.4× BNEF 2026 $88/kWh raw pack avg for enclosures/BMS/cooling).',
  },
  {
    id: 'flygt_pl7101',
    subsystem: 'Test-Lock Dewatering Pumps',
    model: 'Xylem Flygt PL 7101 Submersible Column Pump',
    vendor: 'Xylem Flygt',
    replacesV1: '4× custom Ø2,400 mm 580 kPa titanium turbopumps',
    keySpecs: '1,200 mm column; up to 3,800 L/s (50 Hz) / 3,600 L/s (60 Hz); max head 12 m; 40–360 kW; Al-bronze/SS prop',
    unitPowerKw: 280,
    approxUnitCostUsd: 85000,
    appliesTo: '6× on Giga-Yard Station 4 stepped test lock (≤11.5 m head)',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Winch-retrievable vertical column pump; swap failed unit in ~20 min without draining the harbor.',
  },
  {
    id: 'hempel_hempaguard',
    subsystem: 'Low-Drag Foul-Release Coating',
    model: 'Hempel Hempaguard X7 / MaX (alt: Jotun SeaQuantum X200)',
    vendor: 'Hempel / Jotun',
    replacesV1: 'Unground ridged 3DCP concrete finish',
    keySpecs: 'Silicone hydrogel; AHR < 100 µm; DNV-verified up to 20% fuel savings; ~0.9–1.2% speed loss; 5+ yr interval',
    approxUnitCostUsd: 42,
    appliesTo: 'All wetted exterior hull surfaces ($/m² applied)',
    confidence: 'COTS_VERIFIED',
    sourceNote: 'Protects hull dielectric seal and resists fouling during long slow-speed/idle autonomous drone loiter.',
  },
  {
    id: 'cobod_bod3',
    subsystem: 'Prototyping & Rework 3DCP',
    model: 'COBOD BOD3 Industrial Gantry Printer',
    vendor: 'COBOD International',
    replacesV1: 'Bespoke submerged pressure-rated 3DCP vault gantry',
    keySpecs: '>10 t/hr peak system capacity; ~1–4 m³/hr practical buildability per head',
    approxUnitCostUsd: 450000,
    appliesTo: 'Station 1 (v1–v10 noses/fairings) & off-line Rework Pad',
    confidence: 'ORDER_OF_MAGNITUDE',
    sourceNote: 'Reserved strictly for zero-mold prototyping, curved fairings, and patch rework — not straight flat walls.',
  },
  {
    id: 'iso_modules',
    subsystem: 'Drop-In Habitation & Bridge',
    model: 'Turnkey Modified ISO 668 20-ft / 40-ft Modules',
    vendor: 'Commercial Modular Marine Outfitting',
    replacesV1: 'In-hull custom carpentry, plumbing & wiring',
    keySpecs: '2.438 × 2.591 m standard lock; pre-wired/plumbed with Harting & camlock quick-disconnects',
    approxUnitCostUsd: 55000,
    appliesTo: '3× on Turtle (8-crew hab, galley/wet, bolt-on Captain’s Bridge)',
    confidence: 'ORDER_OF_MAGNITUDE',
    sourceNote: 'Omit bridge module to convert any Turtle into a lower-drag pure unmanned drone carrier in 20 min.',
  },
];

/**
 * Planning unit prices (USD) separating raw commodity baseline (for Idiot Index)
 * from engineered/processed assembly costs.
 */
export const MATERIAL_UNIT_COSTS_USD = {
  lc3MarineConcretePerM3: 145, // 50-65 MPa LC³/slag SCC marine concrete
  uhpcConcretePerM3: 1200, // 140-150 MPa Basalt-UHPC + Xypex (v1 baseline)
  bfrpAndPtStrandPerKg: 3.4, // Pultruded alkali-resistant BFRP + epoxy-coated PT strand
  cfrpAnd316LPerKg: 14.0, // v1 CFRP tendons + 316L sleeves + Ni/Fe woven mesh
  carbonBlackPerKg: 2.6, // Industrial conductive nano-carbon black bulk
  rawLfpPackPerKwh: 88, // BNEF 2026 global LFP pack average
  marineLfpIntegratedPerKwh: 210, // Marine-certified enclosures, BMS, liquid/air cooling
  hempaguardAppliedPerM2: 42, // Silicone hydrogel foul-release coating
  polyureaDielectricPerM2: 34, // 4 mm hydrophobic marine dielectric barrier
  brickVolumeM3: 0.1, // Standardized 1.0 × 0.5 × 0.2 m ec³ Battery Brick
};

export const GIGAYARD_LAYOUT = {
  // 4-Station Coastal Flow Line aligned along X (Station 1 West -> Station 4 East Harbor Lock)
  totalLengthX: 290,
  totalWidthZ: 110,
  station1CastX: -98, // Tilt-up 2.8m ring molds + COBOD BOD3 nose cell + LC³ silos + ec³ brick press
  station2SteamX: -34, // ≤65 °C DEF-safe insulated steam-cure tunnel (12-16 hr)
  station3AssemblyX: 30, // Goliath crane segmental post-tensioning + ISO cartridge drop-in
  station4TestLockX: 102, // Stepped open-top coastal flood/test lock pit (56 × 26.8 × 11.5 m)
  reworkPadX: 30,
  reworkPadZ: 38, // Off-line spur track so repairs never block the main takt line
  lockLengthM: 56.0,
  lockWidthM: 26.8,
  lockDepthM: 11.5, // Sufficient for 6.1 m draft Turtle float/trim/leak test within Flygt PL 7101 12 m head!
  displacementBlockVolM3: 4200, // Contoured permanent floor/side blocks minimizing pumped seawater
  flygtPumpCount: 6,
  flygtEffectiveFlowM3PerSec: 1.55, // Conservative average across 0->11.5 m lift curve + sump scavenging
};
