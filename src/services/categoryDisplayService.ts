export function displayCategory(category: string): string {
  return category.trim().toLowerCase() === "restaurant" ? "Other" : category;
}

export function cuisineGroup(category: string): string {
  const normalized = category.trim().toLowerCase();

  if (normalized === "restaurant" || normalized.includes("takeout") || normalized.includes("food court")) {
    return "Other";
  }
  if (normalized.includes("chinese") || normalized.includes("dumpling") || normalized.includes("cantonese") || normalized.includes("taiwanese") || normalized.includes("hot pot")) {
    return "Chinese";
  }
  if (normalized.includes("japanese") || normalized.includes("sushi") || normalized.includes("ramen") || normalized.includes("yakitori")) {
    return "Japanese";
  }
  if (normalized.includes("indian") || normalized.includes("bangladeshi")) {
    return "Indian";
  }
  if (normalized.includes("thai")) {
    return "Thai";
  }
  if (normalized.includes("korean")) {
    return "Korean";
  }
  if (normalized.includes("vietnamese") || normalized.includes("cambodian") || normalized.includes("malaysian")) {
    return "Southeast Asian";
  }
  if (normalized.includes("turkish") || normalized.includes("kebab") || normalized.includes("halal") || normalized.includes("middle eastern") || normalized.includes("persian") || normalized.includes("lebanese")) {
    return "Middle Eastern";
  }
  if (normalized.includes("mediterranean") || normalized.includes("greek")) {
    return "Mediterranean";
  }
  if (normalized.includes("italian") || normalized.includes("pizza")) {
    return "Italian";
  }
  if (normalized.includes("hamburger") || normalized.includes("burger") || normalized.includes("american") || normalized.includes("steak")) {
    return "American";
  }
  if (normalized.includes("mexican")) {
    return "Mexican";
  }
  if (normalized.includes("chicken") || normalized.includes("fast food")) {
    return "Fast Food";
  }
  if (normalized.includes("vegetarian") || normalized.includes("vegan") || normalized.includes("healthy") || normalized.includes("vegetable")) {
    return "Vegetarian";
  }
  if (normalized.includes("seafood") || normalized.includes("fish")) {
    return "Seafood";
  }
  if (normalized.includes("bar") || normalized.includes("pub") || normalized.includes("bistro") || normalized.includes("gastropub")) {
    return "Pub";
  }
  if (normalized.includes("cafe") || normalized.includes("brunch") || normalized.includes("bakery") || normalized.includes("dessert") || normalized.includes("confectionery")) {
    return "Cafe";
  }
  if (normalized.includes("asian")) {
    return "Asian";
  }

  return displayCategory(category);
}
