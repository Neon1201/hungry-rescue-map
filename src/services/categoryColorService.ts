const PALETTE = {
  denim: "#6579BE",
  sand: "#E9DFD8",
  ember: "#F54800",
  apricot: "#EAB099",
  coral: "#FA6FDA",
  periwinkle: "#AFAFDA",
  petal: "#FDF1F5",
  chestnut: "#8A6729",
  linen: "#ECE7E2",
  sunset: "#EE8E46",
  peach: "#EBC8B3",
  spruce: "#4A7766",
  ocean: "#19485F",
  forest: "#285B23",
  mocha: "#92736C",
  lime: "#D9E0A4",
  golden: "#FFD436",
  mint: "#77E6C5",
  electricBlue: "#1F6EF2",
  orchid: "#F2CFF1",
  blush: "#FDF1F5"
} as const;

const CATEGORY_COLOR_RULES: Array<[string, string]> = [
  ["chinese restaurant", PALETTE.golden],
  ["dumpling restaurant", PALETTE.denim],
  ["fast food restaurant", PALETTE.sunset],
  ["halal restaurant", PALETTE.lime],
  ["indian restaurant", PALETTE.chestnut],
  ["japanese restaurant", PALETTE.orchid],
  ["thai restaurant", PALETTE.forest],
  ["korean restaurant", PALETTE.coral],
  ["pizza restaurant", PALETTE.ember],
  ["hamburger restaurant", PALETTE.denim],
  ["kebab shop", PALETTE.spruce],
  ["takeout restaurant", PALETTE.electricBlue],
  ["hamburger", PALETTE.denim],
  ["burger", PALETTE.denim],
  ["pizza", PALETTE.ember],
  ["indian", PALETTE.chestnut],
  ["chinese", PALETTE.golden],
  ["dumpling", PALETTE.denim],
  ["halal", PALETTE.lime],
  ["thai", PALETTE.forest],
  ["japanese", PALETTE.orchid],
  ["sushi", PALETTE.orchid],
  ["ramen", PALETTE.orchid],
  ["korean", PALETTE.coral],
  ["vietnamese", PALETTE.spruce],
  ["mexican", PALETTE.lime],
  ["italian", PALETTE.ember],
  ["mediterranean", PALETTE.spruce],
  ["middle eastern", PALETTE.chestnut],
  ["turkish", PALETTE.chestnut],
  ["kebab", PALETTE.spruce],
  ["chicken", PALETTE.sunset],
  ["fried", PALETTE.sunset],
  ["cafe", PALETTE.mocha],
  ["coffee", PALETTE.mocha],
  ["bakery", PALETTE.apricot],
  ["donut", PALETTE.orchid],
  ["dessert", PALETTE.orchid],
  ["ice cream", PALETTE.periwinkle],
  ["seafood", PALETTE.ocean],
  ["fish", PALETTE.ocean],
  ["vegetable", PALETTE.mint],
  ["healthy", PALETTE.mint],
  ["vegan", PALETTE.mint],
  ["vegetarian", PALETTE.mint],
  ["bar", PALETTE.chestnut],
  ["pub", PALETTE.chestnut],
  ["fast food", PALETTE.sunset],
  ["takeout", PALETTE.electricBlue],
  ["american", PALETTE.denim],
  ["asian", PALETTE.spruce],
  ["restaurant", PALETTE.ocean]
];

const FALLBACK_CATEGORY_COLORS = [
  PALETTE.denim,
  PALETTE.ember,
  PALETTE.spruce,
  PALETTE.sunset,
  PALETTE.ocean,
  PALETTE.forest,
  PALETTE.mocha,
  PALETTE.chestnut,
  PALETTE.periwinkle,
  PALETTE.apricot,
  PALETTE.coral,
  PALETTE.lime,
  PALETTE.orchid,
  PALETTE.peach
];

export function categoryColor(category: string): string {
  const normalized = category.toLowerCase().replaceAll("/", " ");
  const explicitMatch = CATEGORY_COLOR_RULES.find(([keyword]) => normalized.includes(keyword));
  if (explicitMatch) {
    return explicitMatch[1];
  }

  const seed = [...normalized].reduce((sum, char, index) => sum + char.charCodeAt(0) * (index + 3), 0);
  return FALLBACK_CATEGORY_COLORS[seed % FALLBACK_CATEGORY_COLORS.length];
}
