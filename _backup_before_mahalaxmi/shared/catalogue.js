export const restaurants = [
  { id: 'r1', name: 'Hyderabadi House', cuisine: 'Biryani · North Indian', rating: 4.6, time: '25–35 min', fee: 25, offer: '20% OFF up to ₹100', image: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=900' },
  { id: 'r2', name: 'Dosa District', cuisine: 'South Indian · Breakfast', rating: 4.5, time: '20–30 min', fee: 20, offer: 'Free delivery above ₹199', image: 'https://images.unsplash.com/photo-1630383249896-424e482df921?w=900' },
  { id: 'r3', name: 'The Pizza Project', cuisine: 'Pizza · Italian · Fast Food', rating: 4.4, time: '30–40 min', fee: 30, offer: 'Buy 1 Get 1', image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=900' },
  { id: 'r4', name: 'Punjabi Tadka', cuisine: 'North Indian · Thalis', rating: 4.7, time: '25–35 min', fee: 25, offer: '₹75 OFF above ₹299', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=900' }
];
export const foods = [
  { id: 'f1', restaurantId: 'r1', name: 'Hyderabadi Chicken Dum Biryani', category: 'Biryani', price: 249, rating: 4.8, veg: false, description: 'Fragrant basmati rice, slow-cooked with aromatic spices.', image: 'https://images.unsplash.com/photo-1563379091339-03246963d96c?w=800', tag: 'Bestseller' },
  { id: 'f2', restaurantId: 'r1', name: 'Paneer Dum Biryani', category: 'Biryani', price: 219, rating: 4.6, veg: true, description: 'Layered basmati rice with paneer and signature masala.', image: 'https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=800', tag: 'Veg favourite' },
  { id: 'f3', restaurantId: 'r1', name: 'Chicken 65', category: 'Starters', price: 189, rating: 4.5, veg: false, description: 'Crispy, spicy and tossed with curry leaves.', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=800' },
  { id: 'f4', restaurantId: 'r2', name: 'Masala Dosa', category: 'South Indian', price: 119, rating: 4.7, veg: true, description: 'Golden crisp dosa with potato masala, chutneys and sambar.', image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=800', tag: 'Popular' },
  { id: 'f5', restaurantId: 'r2', name: 'Idli Vada Combo', category: 'South Indian', price: 99, rating: 4.5, veg: true, description: 'Soft idlis and crunchy vada with fresh accompaniments.', image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=800' },
  { id: 'f6', restaurantId: 'r3', name: 'Farmhouse Pizza', category: 'Pizza', price: 299, rating: 4.6, veg: true, description: 'Loaded with capsicum, onion, tomato and mozzarella.', image: 'https://images.unsplash.com/photo-1579751626657-72bc17010498?w=800', tag: 'Chef pick' },
  { id: 'f7', restaurantId: 'r3', name: 'Classic Margherita', category: 'Pizza', price: 229, rating: 4.4, veg: true, description: 'Tomato, basil and mozzarella on a hand-stretched base.', image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800' },
  { id: 'f8', restaurantId: 'r4', name: 'Punjabi Deluxe Thali', category: 'Thali', price: 279, rating: 4.8, veg: true, description: 'A hearty meal with dal, paneer, roti, rice and dessert.', image: 'https://images.unsplash.com/photo-1547592180-85f173990554?w=800', tag: 'Full meal' },
  { id: 'f9', restaurantId: 'r4', name: 'Butter Chicken Combo', category: 'North Indian', price: 289, rating: 4.7, veg: false, description: 'Creamy tomato chicken curry served with naan.', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=800' },
  { id: 'f10', restaurantId: 'r4', name: 'Gulab Jamun (2 pcs)', category: 'Desserts', price: 69, rating: 4.6, veg: true, description: 'Warm, soft khoya dumplings soaked in cardamom syrup.', image: 'https://images.unsplash.com/photo-1666190092159-8d9b3f2e6b6a?w=800' }
];

// Ingredients, paid add-ons ("extra demands") and whether the customer can pick a spice level.
// Merged into the sample dishes above; dishes saved by the admin keep their own values.
export const foodExtras = {
  f1: { spiceOptions: true, ingredients: ['Basmati rice', 'Chicken', 'Yoghurt', 'Fried onions', 'Saffron', 'Mint', 'Ghee', 'Whole spices'], addons: [{ id: 'a1', name: 'Extra raita', price: 30 }, { id: 'a2', name: 'Boiled egg', price: 20 }, { id: 'a3', name: 'Extra chicken piece', price: 80 }] },
  f2: { spiceOptions: true, ingredients: ['Basmati rice', 'Paneer', 'Yoghurt', 'Fried onions', 'Saffron', 'Mint', 'Ghee', 'Whole spices'], addons: [{ id: 'a1', name: 'Extra raita', price: 30 }, { id: 'a2', name: 'Extra paneer', price: 60 }, { id: 'a3', name: 'Mirchi ka salan', price: 40 }] },
  f3: { spiceOptions: true, ingredients: ['Chicken', 'Red chilli', 'Ginger-garlic', 'Curry leaves', 'Rice flour', 'Lemon'], addons: [{ id: 'a1', name: 'Mint mayo dip', price: 25 }, { id: 'a2', name: 'Onion salad', price: 20 }] },
  f4: { spiceOptions: false, ingredients: ['Rice & urad dal batter', 'Potato masala', 'Coconut chutney', 'Sambar', 'Ghee'], addons: [{ id: 'a1', name: 'Extra sambar', price: 20 }, { id: 'a2', name: 'Cheese topping', price: 40 }, { id: 'a3', name: 'Butter roast', price: 25 }] },
  f5: { spiceOptions: false, ingredients: ['Rice & urad dal batter', 'Urad dal vada', 'Coconut chutney', 'Sambar'], addons: [{ id: 'a1', name: 'Extra vada', price: 35 }, { id: 'a2', name: 'Podi with ghee', price: 25 }] },
  f6: { spiceOptions: false, ingredients: ['Pizza base', 'Tomato sauce', 'Mozzarella', 'Capsicum', 'Onion', 'Tomato', 'Mushroom', 'Oregano'], addons: [{ id: 'a1', name: 'Extra cheese', price: 60 }, { id: 'a2', name: 'Cheese-burst crust', price: 90 }, { id: 'a3', name: 'Jalapeños', price: 40 }] },
  f7: { spiceOptions: false, ingredients: ['Pizza base', 'Tomato sauce', 'Mozzarella', 'Fresh basil', 'Olive oil'], addons: [{ id: 'a1', name: 'Extra cheese', price: 60 }, { id: 'a2', name: 'Thin crust', price: 0 }, { id: 'a3', name: 'Garlic dip', price: 30 }] },
  f8: { spiceOptions: true, ingredients: ['Dal makhani', 'Paneer butter masala', 'Mixed veg', 'Jeera rice', 'Butter roti', 'Salad', 'Gulab jamun'], addons: [{ id: 'a1', name: 'Extra roti (2)', price: 30 }, { id: 'a2', name: 'Sweet lassi', price: 60 }] },
  f9: { spiceOptions: true, ingredients: ['Chicken tikka', 'Tomato', 'Butter', 'Fresh cream', 'Kasuri methi', 'Butter naan'], addons: [{ id: 'a1', name: 'Extra butter naan', price: 45 }, { id: 'a2', name: 'Jeera rice', price: 70 }] },
  f10: { spiceOptions: false, ingredients: ['Khoya', 'Sugar syrup', 'Cardamom', 'Rose water', 'Ghee'], addons: [{ id: 'a1', name: 'Extra piece', price: 30 }, { id: 'a2', name: 'Vanilla ice cream scoop', price: 50 }] },
};
for (const food of foods) Object.assign(food, foodExtras[food.id] || {});
