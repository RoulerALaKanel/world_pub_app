// City → coordinates lookup used to place profiles on the map.
// Profiles only store a free-text `location` ("Lyon", "Paris 11e",
// "Marseille, France"…); a city absent from this table is not shown on the map.
// Coordinates: approximate city centres (city-level precision is enough here).

type LatLng = { lat: number; lng: number };

const CITIES: Record<string, [number, number]> = {
  // ── 50 plus grandes villes ──
  paris: [48.8566, 2.3522], marseille: [43.2965, 5.3698], lyon: [45.764, 4.8357], toulouse: [43.6047, 1.4442],
  nice: [43.7102, 7.262], nantes: [47.2184, -1.5536], montpellier: [43.6108, 3.8767], strasbourg: [48.5734, 7.7521],
  bordeaux: [44.8378, -0.5792], lille: [50.6292, 3.0573], rennes: [48.1173, -1.6778], reims: [49.2583, 4.0317],
  toulon: [43.1242, 5.928], 'saint-etienne': [45.4397, 4.3872], 'le havre': [49.4944, 0.1079], grenoble: [45.1885, 5.7245],
  dijon: [47.322, 5.0415], angers: [47.4784, -0.5632], nimes: [43.8367, 4.3601], villeurbanne: [45.7719, 4.8902],
  'clermont-ferrand': [45.7772, 3.087], 'le mans': [48.0061, 0.1996], 'aix-en-provence': [43.5297, 5.4474], brest: [48.3904, -4.4861],
  tours: [47.3941, 0.6848], amiens: [49.8941, 2.2958], limoges: [45.8336, 1.2611], annecy: [45.8992, 6.1294],
  perpignan: [42.6887, 2.8948], 'boulogne-billancourt': [48.8397, 2.2399], metz: [49.1193, 6.1757], besancon: [47.2378, 6.0241],
  orleans: [47.9029, 1.9093], rouen: [49.4432, 1.0999], 'saint-denis': [48.9362, 2.3574], argenteuil: [48.9472, 2.2467],
  mulhouse: [47.7508, 7.3359], montreuil: [48.8638, 2.4485], caen: [49.1829, -0.3707], nancy: [48.6921, 6.1844],
  'saint-paul': [-21.0096, 55.2707], roubaix: [50.6942, 3.1746], tourcoing: [50.7239, 3.1612], nanterre: [48.8924, 2.2071],
  vitry: [48.7875, 2.3928], avignon: [43.9493, 4.8055], creteil: [48.7904, 2.4556], poitiers: [46.5802, 0.3404],
  // ── Préfectures et villes moyennes ──
  ajaccio: [41.9192, 8.7386], bastia: [42.6973, 9.4509], 'la rochelle': [46.1603, -1.1511], pau: [43.2951, -0.3708],
  bayonne: [43.4929, -1.4748], biarritz: [43.4832, -1.5586], cannes: [43.5528, 7.0174], antibes: [43.5804, 7.1251],
  calais: [50.9513, 1.8587], dunkerque: [51.0343, 2.3768], valence: [44.9334, 4.8924], chambery: [45.5646, 5.9178],
  troyes: [48.2973, 4.0744], lorient: [47.7483, -3.3702], vannes: [47.6582, -2.7608], quimper: [47.9975, -4.0979],
  'saint-malo': [48.6493, -2.0257], 'saint-nazaire': [47.2735, -2.2138], colmar: [48.0794, 7.3585], beziers: [43.3442, 3.2158],
  narbonne: [43.1839, 3.0042], carcassonne: [43.2121, 2.3537], albi: [43.9289, 2.148], montauban: [44.0176, 1.355],
  agen: [44.2033, 0.6163], angouleme: [45.6484, 0.1562], niort: [46.3237, -0.4588],
  'la roche-sur-yon': [46.6705, -1.426], cholet: [47.0603, -0.8783], laval: [48.0707, -0.7734], chartres: [48.4439, 1.489],
  blois: [47.5861, 1.3359], bourges: [47.081, 2.3988], chateauroux: [46.8103, 1.6913], nevers: [46.9896, 3.159],
  auxerre: [47.7982, 3.5673], macon: [46.3069, 4.8287], 'chalon-sur-saone': [46.7806, 4.8539], 'bourg-en-bresse': [46.2052, 5.2255],
  roanne: [46.0367, 4.0681], vichy: [46.1278, 3.4258], moulins: [46.5646, 3.3326], aurillac: [44.9264, 2.4397],
  'le puy-en-velay': [45.0434, 3.885], rodez: [44.3506, 2.575], cahors: [44.4475, 1.4419], tarbes: [43.2328, 0.0781],
  'mont-de-marsan': [43.8902, -0.4997], perigueux: [45.1846, 0.7214], brive: [45.1589, 1.5321], 'brive-la-gaillarde': [45.1589, 1.5321],
  gueret: [46.1716, 1.8717], tulle: [45.2673, 1.7696], saintes: [45.7464, -0.6339], cognac: [45.6958, -0.3287],
  arras: [50.291, 2.7775], 'boulogne-sur-mer': [50.7264, 1.6147], valenciennes: [50.3571, 3.5235], douai: [50.3714, 3.08],
  lens: [50.4322, 2.8333], beauvais: [49.4295, 2.0807], compiegne: [49.4179, 2.8261], 'saint-quentin': [49.8465, 3.2876],
  laon: [49.5641, 3.6199], soissons: [49.3817, 3.3236], 'charleville-mezieres': [49.7629, 4.7262], 'chalons-en-champagne': [48.9566, 4.3631],
  'bar-le-duc': [48.7727, 5.1606], epinal: [48.1724, 6.4497], 'saint-die-des-vosges': [48.2849, 6.9493], belfort: [47.6378, 6.8629],
  montbeliard: [47.5097, 6.7985], vesoul: [47.6227, 6.1556], 'lons-le-saunier': [46.6748, 5.5541], evreux: [49.0241, 1.1508],
  cherbourg: [49.6337, -1.6222], 'saint-lo': [49.1157, -1.0906], alencon: [48.4329, 0.0913], lisieux: [49.1462, 0.2266],
  dieppe: [49.9225, 1.0782], 'saint-brieuc': [48.5141, -2.7653], morlaix: [48.5776, -3.8278], lannion: [48.7326, -3.4566],
  gap: [44.5594, 6.0786], digne: [44.0925, 6.2356], 'digne-les-bains': [44.0925, 6.2356], frejus: [43.4332, 6.7369],
  'saint-tropez': [43.2727, 6.6406], hyeres: [43.1204, 6.1286], arles: [43.6768, 4.6303], 'salon-de-provence': [43.6403, 5.0972],
  martigues: [43.4053, 5.0475], aubagne: [43.2928, 5.5708], orange: [44.1381, 4.8075], carpentras: [44.0559, 5.0481],
  ales: [44.1249, 4.0817], sete: [43.4028, 3.6928], mende: [44.5181, 3.5006], privas: [44.7353, 4.5992],
  annemasse: [46.1934, 6.2342], thonon: [46.3705, 6.4797], 'thonon-les-bains': [46.3705, 6.4797], chamonix: [45.9237, 6.8694],
  'aix-les-bains': [45.6886, 5.9153], vienne: [45.5255, 4.8745], 'villefranche-sur-saone': [45.9894, 4.7186], foix: [42.9649, 1.6054],
  auch: [43.6465, 0.5855], 'saint-gaudens': [43.1077, 0.7234], castres: [43.6059, 2.2397], millau: [44.0986, 3.0783],
  versailles: [48.8049, 2.1204], 'saint-germain-en-laye': [48.8989, 2.0938], cergy: [49.0364, 2.0761], pontoise: [49.0507, 2.1008],
  evry: [48.6294, 2.4417], melun: [48.5397, 2.6605], meaux: [48.9601, 2.8788], fontainebleau: [48.4047, 2.7016],
  'neuilly-sur-seine': [48.8846, 2.2697], 'issy-les-moulineaux': [48.8245, 2.2732], 'levallois-perret': [48.895, 2.2876], courbevoie: [48.8973, 2.2522],
  'la defense': [48.8918, 2.2361], vincennes: [48.8474, 2.4392], 'rueil-malmaison': [48.8778, 2.1803], 'aulnay-sous-bois': [48.9386, 2.4973],
  // ── Outre-mer ──
  'saint-denis-reunion': [-20.8823, 55.4504], 'saint-pierre': [-21.3393, 55.4781], 'fort-de-france': [14.6161, -61.0588],
  'pointe-a-pitre': [16.2411, -61.5331], 'basse-terre': [15.9985, -61.7255], cayenne: [4.9224, -52.3135], mamoudzou: [-12.7806, 45.2279],
  noumea: [-22.2758, 166.458], papeete: [-17.5516, -149.5585],
  // ── Pays limitrophes (créateurs francophones) ──
  bruxelles: [50.8503, 4.3517], geneve: [46.2044, 6.1432], lausanne: [46.5197, 6.6323], luxembourg: [49.6116, 6.1319],
  monaco: [43.7384, 7.4246], montreal: [45.5019, -73.5674], quebec: [46.8139, -71.208],
};

/** "Saint-Étienne (42)" → "saint-etienne" */
function normalize(s: string): string {
  return s
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte')
    .replace(/[’']/g, ' ')
    .trim();
}

/**
 * Finds the city in a free-text location. Tries the whole text, then the part
 * before a comma / parenthesis / digits ("Paris 11e", "Lyon, France").
 */
export function geocodeCity(location: string | null | undefined): LatLng | null {
  if (!location) return null;
  const n = normalize(location);
  const candidates = [
    n,
    n.split(/[,(/]/)[0].trim(),
    n.replace(/\d+(er|e|eme)?\b/g, '').replace(/[,()]/g, ' ').replace(/\s+/g, ' ').trim(),
    n.split(/[,(/]/)[0].replace(/\d+(er|e|eme)?\b/g, '').trim(),
    // "Paris France" (no comma). Tried last: "Fort-de-France" must match as a whole first
    n.replace(/(\s+-)?\s+france$/, ''),
  ];
  for (const c of candidates) {
    const hit = CITIES[c] ?? CITIES[c.replace(/\s+/g, '-')];
    if (hit) return { lat: hit[0], lng: hit[1] };
  }
  return null;
}

/**
 * Spreads profiles of the same city a little (≈ up to 1.5 km), deterministically
 * from their id, so markers do not sit exactly on top of each other.
 */
export function spread(point: LatLng, id: string): LatLng {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const angle = ((h >>> 0) % 360) * (Math.PI / 180);
  const radius = 0.004 + (((h >>> 8) % 100) / 100) * 0.01;
  return { lat: point.lat + radius * Math.sin(angle), lng: point.lng + radius * Math.cos(angle) * 1.4 };
}
