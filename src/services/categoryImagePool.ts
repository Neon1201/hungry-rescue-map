const CATEGORY_KEYWORDS: Record<string, string[]> = {
  asian: ["asian-food,restaurant", "ramen,noodles", "dim-sum,asian-cuisine"],
  bakery: ["bakery,pastry", "bread,croissant", "cake,dessert"],
  burgers: ["burger,fries", "cheeseburger,fast-food", "hamburger,restaurant"],
  cafe: ["cafe,coffee", "latte,coffee-shop", "brunch,cafe"],
  "fast food": ["fast-food,meal", "takeout,fast-food", "fried-chicken,combo-meal"],
  mexican: ["mexican-food,tacos", "burrito,restaurant", "nachos,mexican-cuisine"],
  noodles: ["noodles,bowl", "udon,ramen", "stir-fry-noodles,restaurant"],
  pizza: ["pizza,slice", "pepperoni-pizza,restaurant", "wood-fired-pizza"],
  restaurant: ["restaurant,food", "dining,table", "meal,restaurant-interior"],
  snacks: ["snacks,finger-food", "chips,appetizer", "street-food,snack"],
  sushi: ["sushi,restaurant", "sashimi,japanese-food", "nigiri,sushi-roll"],
  "vegan and vegetarian restaurant": ["vegan,restaurant", "vegetarian,salad-bowl", "plant-based,healthy-food"]
};

function normalizeCategory(value: string): string {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function hashString(value: string): number {
  let hash = 0;
  for (let idx = 0; idx < value.length; idx += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(idx);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function pickCategoryImageUrl(category: string, id: string): string | undefined {
  const normalizedCategory = normalizeCategory(category);
  const keywordPool = CATEGORY_KEYWORDS[normalizedCategory] ?? CATEGORY_KEYWORDS.restaurant;
  if (!keywordPool || keywordPool.length === 0) {
    return undefined;
  }

  const hash = hashString(id);
  const keyword = keywordPool[hash % keywordPool.length];
  const lock = hash % 1_000_000;
  return `https://loremflickr.com/640/480/${keyword}?lock=${lock}`;
}
