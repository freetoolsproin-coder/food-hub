// Both customer apps pass the menu of the selected restaurant. A number finds the dish with that
// number on the printed menu card.
export function searchMenu(foods, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return foods;
  if (/^\d{1,4}$/.test(query.trim())) return foods.filter((food) => food.code === Number(query));
  return foods.filter((food) => {
    const text = [food.name, food.description, food.category, ...(food.ingredients || [])].join(' ').toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
