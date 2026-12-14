// Menu of Mahalaxmi Tiffin Centre (pure veg), copied from the printed menu card.
// Prices are in rupees. Photos are representative stock photos: replace them from the
// admin panel with real photos of each dish.
// Bump CATALOGUE_VERSION when this file changes to replace the menu saved by the API
// (server/data/db.json). Users and orders are kept.
export const CATALOGUE_VERSION = 2;

const photo = (id) => `https://images.unsplash.com/photo-${id}?w=800`;
const IMG = {
  thali: photo('1546833999-b9f581a1996d'),
  mealSpread: photo('1665660710687-b44c50751054'),
  vegBiryani: photo('1633945274405-b6c8069047b0'),
  whiteRice: photo('1516684732162-798a0062be99'),
  lemonRice: photo('1512058564366-18510be2db19'),
  tomatoRice: photo('1603133872878-684f208fb84b'),
  masalaDosa: photo('1668236543090-82eba5ee5976'),
  plainDosa: photo('1630409351241-e90e7f5e434d'),
  dosaChutney: photo('1694849789325-914b71ab4075'),
  idli: photo('1589301760014-d929f3979dbc'),
  idliVada: photo('1630383249896-424e482df921'),
  fritters: photo('1601050690597-df0568f70950'),
};

export const restaurants = [
  { id: 'mahalaxmi', name: 'Mahalaxmi Tiffin Centre', cuisine: 'South Indian · Tiffins · Meals · Pure Veg', rating: null, time: '20–30 min', fee: 25, offer: 'Branches: Aghapura · High Court · Budwel', image: IMG.idliVada },
];

const BATTER = 'Rice & urad dal batter';
const SIDES = ['Coconut chutney', 'Sambar'];
const freeSides = [{ id: 'chutney', name: 'Extra chutney', price: 0 }, { id: 'sambar', name: 'Extra sambar', price: 0 }];
const papad = [{ id: 'papad', name: 'Extra papad', price: 15 }];

// [id, name, price, image, description, ingredients, extras]
const menu = {
  Meals: [
    ['plate-meals', 'Plate Meals', 110, IMG.thali, 'A South Indian plate meal with rice and accompaniments.', ['Rice', 'Dal', 'Sambar', 'Rasam', 'Vegetable curry', 'Curd', 'Pickle'], papad],
    ['full-meals', 'Full Meals', 130, IMG.mealSpread, 'A full South Indian meal with rice and accompaniments.', ['Rice', 'Dal', 'Sambar', 'Rasam', 'Vegetable curry', 'Curd', 'Pickle'], papad],
  ],
  Rice: [
    ['vegetable-biryani', 'Vegetable Biryani', 90, IMG.vegBiryani, 'Rice cooked with mixed vegetables and biryani spices.', ['Basmati rice', 'Mixed vegetables', 'Onion', 'Mint', 'Biryani spices'], papad],
    ['curd-rice', 'Curd Rice', 80, IMG.whiteRice, 'Soft rice mixed with curd and a mustard–curry leaf tempering.', ['Rice', 'Curd', 'Mustard seeds', 'Curry leaves', 'Green chilli', 'Ginger'], papad],
    ['jeera-rice', 'Jeera Rice', 80, IMG.lemonRice, 'Rice tempered with cumin and ghee.', ['Rice', 'Cumin', 'Ghee', 'Coriander'], papad],
    ['lemon-rice', 'Lemon Rice', 80, IMG.lemonRice, 'Tangy rice with lemon, peanuts and curry leaves.', ['Rice', 'Lemon', 'Peanuts', 'Turmeric', 'Curry leaves', 'Green chilli'], papad],
    ['tomato-rice', 'Tomato Rice', 80, IMG.tomatoRice, 'Rice cooked in a spiced tomato masala.', ['Rice', 'Tomato', 'Onion', 'Green chilli', 'Curry leaves', 'Spices'], papad],
    ['sambar-rice', 'Sambar Rice', 90, IMG.whiteRice, 'Rice cooked with lentils, vegetables and sambar spices.', ['Rice', 'Toor dal', 'Vegetables', 'Tamarind', 'Sambar powder'], papad],
    ['extra-papad', 'Extra Papad', 15, IMG.thali, 'A crisp papad to go with your meal.', ['Papad'], []],
  ],
  'Puri & Upma': [
    ['single-puri', 'Single Puri', 40, IMG.thali, 'One puri served with potato curry.', ['Wheat flour', 'Potato curry'], []],
    ['puri', 'Puri', 70, IMG.thali, 'Puris served with potato curry.', ['Wheat flour', 'Potato curry'], []],
    ['single-upma', 'Single Upma', 30, IMG.tomatoRice, 'A small serving of upma.', ['Semolina (rava)', 'Onion', 'Green chilli', 'Curry leaves', 'Mustard seeds'], [freeSides[0]]],
    ['upma', 'Upma', 50, IMG.tomatoRice, 'Savoury semolina upma with chutney.', ['Semolina (rava)', 'Onion', 'Green chilli', 'Curry leaves', 'Mustard seeds'], [freeSides[0]]],
  ],
  Dosa: [
    ['plain-dosa', 'Plain Dosa', 50, IMG.plainDosa, 'Crisp plain dosa with chutney and sambar.', [BATTER, ...SIDES], freeSides],
    ['masala-dosa', 'Masala Dosa', 50, IMG.masalaDosa, 'Crisp dosa filled with potato masala.', [BATTER, 'Potato masala', ...SIDES], freeSides],
    ['onion-dosa', 'Onion Dosa', 50, IMG.plainDosa, 'Dosa topped with chopped onion.', [BATTER, 'Onion', 'Green chilli', ...SIDES], freeSides],
    ['plain-butter-karampodi-dosa', 'Plain Butter Karampodi Dosa', 70, IMG.plainDosa, 'Butter dosa dusted with spicy karampodi.', [BATTER, 'Butter', 'Karampodi (spice powder)', ...SIDES], freeSides],
    ['butter-masala-dosa', 'Butter Masala Dosa', 80, IMG.masalaDosa, 'Butter-roasted dosa with potato masala.', [BATTER, 'Butter', 'Potato masala', ...SIDES], freeSides],
    ['butter-onion-dosa', 'Butter Onion Dosa', 80, IMG.plainDosa, 'Butter-roasted onion dosa.', [BATTER, 'Butter', 'Onion', ...SIDES], freeSides],
    ['butter-chutney-dosa', 'Butter Chutney Dosa', 80, IMG.dosaChutney, 'Butter dosa spread with chutney.', [BATTER, 'Butter', 'Chutney', ...SIDES], freeSides],
    ['butter-paneer-dosa', 'Butter Paneer Dosa', 100, IMG.dosaChutney, 'Butter dosa filled with paneer.', [BATTER, 'Butter', 'Paneer', ...SIDES], freeSides],
    ['butter-cheese-dosa', 'Butter Cheese Dosa', 100, IMG.dosaChutney, 'Butter dosa topped with cheese.', [BATTER, 'Butter', 'Cheese', ...SIDES], freeSides],
    ['butter-cheese-paneer-dosa', 'Butter Cheese Paneer Dosa', 140, IMG.dosaChutney, 'Butter dosa with cheese and paneer.', [BATTER, 'Butter', 'Cheese', 'Paneer', ...SIDES], freeSides],
    ['double-cheese-butter-dosa', 'Double Cheese Butter Dosa', 140, IMG.dosaChutney, 'Butter dosa with a double layer of cheese.', [BATTER, 'Butter', 'Double cheese', ...SIDES], freeSides],
    ['butter-pizza-dosa', 'Butter Pizza Dosa', 200, IMG.dosaChutney, 'Butter dosa with pizza-style toppings and cheese.', [BATTER, 'Butter', 'Cheese', 'Capsicum', 'Onion', 'Tomato', 'Pizza sauce', ...SIDES], freeSides],
  ],
  Idly: [
    ['idly', 'Idly', 50, IMG.idli, 'Soft steamed idlis with chutney and sambar.', [BATTER, ...SIDES], freeSides],
    ['single-idly', 'Single Idly', 30, IMG.idli, 'One steamed idly with chutney and sambar.', [BATTER, ...SIDES], freeSides],
    ['idly-wada', 'Idly Wada', 50, IMG.idliVada, 'Idly and wada with chutney and sambar.', [BATTER, 'Urad dal wada', ...SIDES], freeSides],
    ['butter-idly', 'Butter Idly', 80, IMG.idli, 'Idlis served with butter.', [BATTER, 'Butter', ...SIDES], freeSides],
    ['sambar-idly', 'Sambar Idly', 60, IMG.idliVada, 'Idlis soaked in hot sambar.', [BATTER, 'Sambar'], freeSides],
    ['single-sambar-idly', 'Single Sambar Idly', 40, IMG.idliVada, 'One idly soaked in hot sambar.', [BATTER, 'Sambar'], freeSides],
    ['idly-wada-sambar', 'Idly Wada Sambar', 60, IMG.idliVada, 'Idly and wada soaked in sambar.', [BATTER, 'Urad dal wada', 'Sambar'], freeSides],
    ['tawa-idly', 'Tawa Idly', 100, IMG.idli, 'Idlis tossed on the tawa with butter and spices.', [BATTER, 'Butter', 'Onion', 'Tomato', 'Spices'], freeSides],
    ['tawa-cheese-idly', 'Tawa Cheese Idly', 110, IMG.idli, 'Tawa idly topped with cheese.', [BATTER, 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese'], freeSides],
    ['tawa-paneer-idly', 'Tawa Paneer Idly', 110, IMG.idli, 'Tawa idly with paneer.', [BATTER, 'Butter', 'Onion', 'Tomato', 'Spices', 'Paneer'], freeSides],
    ['tawa-cheese-paneer-idly', 'Tawa Cheese Paneer Idly', 120, IMG.idli, 'Tawa idly with cheese and paneer.', [BATTER, 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese', 'Paneer'], freeSides],
  ],
  Wada: [
    ['wada', 'Wada', 50, IMG.idliVada, 'Crisp urad dal wadas with chutney and sambar.', ['Urad dal', 'Green chilli', 'Curry leaves', 'Ginger', 'Black pepper', ...SIDES], freeSides],
    ['single-wada', 'Single Wada', 30, IMG.idliVada, 'One crisp urad dal wada.', ['Urad dal', 'Green chilli', 'Curry leaves', 'Ginger', 'Black pepper', ...SIDES], freeSides],
    ['sambar-wada', 'Sambar Wada', 60, IMG.idliVada, 'Wadas soaked in hot sambar.', ['Urad dal', 'Green chilli', 'Curry leaves', 'Sambar'], freeSides],
    ['single-sambar-wada', 'Single Sambar Wada', 35, IMG.idliVada, 'One wada soaked in hot sambar.', ['Urad dal', 'Green chilli', 'Curry leaves', 'Sambar'], freeSides],
    ['tawa-wada', 'Tawa Wada', 100, IMG.idliVada, 'Wada tossed on the tawa with butter and spices.', ['Urad dal', 'Butter', 'Onion', 'Tomato', 'Spices'], freeSides],
    ['tawa-cheese-wada', 'Tawa Cheese Wada', 110, IMG.idliVada, 'Tawa wada topped with cheese.', ['Urad dal', 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese'], freeSides],
    ['tawa-paneer-wada', 'Tawa Paneer Wada', 110, IMG.idliVada, 'Tawa wada with paneer.', ['Urad dal', 'Butter', 'Onion', 'Tomato', 'Spices', 'Paneer'], freeSides],
    ['tawa-cheese-paneer-wada', 'Tawa Cheese Paneer Wada', 120, IMG.idliVada, 'Tawa wada with cheese and paneer.', ['Urad dal', 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese', 'Paneer'], freeSides],
  ],
  'Mysore Bhaji': [
    ['mysore-bhaji', 'Mysore Bhaji', 50, IMG.fritters, 'Soft, fluffy Mysore bhajis with chutney.', ['Maida', 'Curd', 'Rice flour', 'Green chilli', 'Ginger', 'Cumin', 'Curry leaves'], [freeSides[0]]],
    ['single-mysore-bhaji', 'Single Mysore Bhaji', 30, IMG.fritters, 'A small serving of Mysore bhaji.', ['Maida', 'Curd', 'Rice flour', 'Green chilli', 'Ginger', 'Cumin', 'Curry leaves'], [freeSides[0]]],
    ['tawa-mysore-bhaji', 'Tawa Mysore Bhaji', 100, IMG.fritters, 'Mysore bhaji tossed on the tawa with butter and spices.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices'], [freeSides[0]]],
    ['tawa-cheese-mysore-bhaji', 'Tawa Cheese Mysore Bhaji', 110, IMG.fritters, 'Tawa Mysore bhaji topped with cheese.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese'], [freeSides[0]]],
    ['tawa-paneer-mysore-bhaji', 'Tawa Paneer Mysore Bhaji', 110, IMG.fritters, 'Tawa Mysore bhaji with paneer.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices', 'Paneer'], [freeSides[0]]],
    ['tawa-cheese-paneer-mysore-bhaji', 'Tawa Cheese Paneer Mysore Bhaji', 120, IMG.fritters, 'Tawa Mysore bhaji with cheese and paneer.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese', 'Paneer'], [freeSides[0]]],
  ],
  Uthapam: [
    ['uthapam', 'Uthapam', 80, IMG.plainDosa, 'Thick dosa topped with onion, tomato and chilli.', [BATTER, 'Onion', 'Tomato', 'Green chilli', 'Coriander', ...SIDES], freeSides],
    ['butter-uthapam', 'Butter Uthapam', 100, IMG.plainDosa, 'Uthapam cooked with butter.', [BATTER, 'Butter', 'Onion', 'Tomato', 'Green chilli', 'Coriander', ...SIDES], freeSides],
  ],
};

export const foods = Object.entries(menu).flatMap(([category, items]) => items.map(([id, name, price, image, description, ingredients, addons]) => ({
  id, restaurantId: 'mahalaxmi', name, category, price, rating: null, veg: true, description, image,
  ingredients, addons: addons.map((a) => ({ ...a })), spiceOptions: false,
})));

// Kept for older saved data: ingredients/add-ons by dish id.
export const foodExtras = Object.fromEntries(foods.map((f) => [f.id, { ingredients: f.ingredients, addons: f.addons, spiceOptions: f.spiceOptions }]));
