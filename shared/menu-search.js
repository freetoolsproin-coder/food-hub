// Both customer apps pass the menu of the selected restaurant.
export function searchMenu(foods, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return foods;
  return foods.filter((food) => {
    const text = [food.name, food.description, food.category, ...(food.ingredients || [])].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
