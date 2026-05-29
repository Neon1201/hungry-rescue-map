import type { Restaurant } from "../types";

export type RecommendedDish = {
  name: string;
};

function dishNamesForCategory(category: string): string[] {
  const normalized = category.toLowerCase();

  if (normalized.includes("sushi") || normalized.includes("japanese")) {
    return ["Salmon nigiri", "Spicy tuna roll", "Miso soup"];
  }
  if (normalized.includes("ramen")) {
    return ["Tonkotsu ramen", "Soft egg topping", "Gyoza"];
  }
  if (normalized.includes("pizza")) {
    return ["Margherita pizza", "Pepperoni slice", "Garlic knots"];
  }
  if (normalized.includes("healthy") || normalized.includes("salad")) {
    return ["Grain bowl", "Avocado salad", "Fresh juice"];
  }
  if (normalized.includes("cafe") || normalized.includes("coffee")) {
    return ["Iced latte", "Breakfast sandwich", "Banana bread"];
  }
  if (normalized.includes("bakery") || normalized.includes("donut")) {
    return ["Butter croissant", "Glazed donut", "Cold brew"];
  }
  if (normalized.includes("chicken")) {
    return ["Crispy chicken box", "Honey wings", "Seasoned fries"];
  }
  if (normalized.includes("indian")) {
    return ["Chicken tikka", "Garlic naan", "Mango lassi"];
  }
  if (normalized.includes("middle eastern") || normalized.includes("mediterranean")) {
    return ["Falafel plate", "Chicken shawarma", "Hummus"];
  }

  return ["Signature combo", "Chef special", "Popular side"];
}

export function recommendedDishesForCategory(category: string): string[] {
  return dishNamesForCategory(category);
}

export function recommendedDishesForRestaurant(restaurant: Restaurant): RecommendedDish[] {
  return dishNamesForCategory(restaurant.category).map((name) => ({
    name
  }));
}
