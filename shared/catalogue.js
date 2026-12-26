// Menu of Shree Maha Lakshmi Tiffin Center (pure veg), copied from the printed menu card.
// Prices are in rupees. Photos are representative stock photos: replace them from the
// admin panel with real photos of each dish.
// The 52 dishes in `menu` are the printed menu card. The dishes in `added` are common
// tiffin-centre items with SAMPLE prices, so they start hidden: set the price and turn on the
// ones the hotel really sells in Hotel login > Menu.
// To add dishes for hotels that already run the app: raise CATALOGUE_VERSION and put the new
// dishes in a list with that version. Prices and edits already saved are never overwritten.
export const CATALOGUE_VERSION = 3;

const photo = (id) => `https://images.unsplash.com/photo-${id}?w=800`;
const IMG = {
  thali: photo('1546833999-b9f581a1996d'),
  mealSpread: photo('1665660710687-b44c50751054'),
  whiteRice: photo('1516684732162-798a0062be99'),
  masalaDosa: photo('1668236543090-82eba5ee5976'),
  plainDosa: photo('1630409351241-e90e7f5e434d'),
  dosaChutney: photo('1694849789325-914b71ab4075'),
  idli: photo('1589301760014-d929f3979dbc'),
  idliVada: photo('1630383249896-424e482df921'),
  samosa: photo('1601050690597-df0568f70950'),
};

// Stock photos used in earlier versions that were wrong for a pure-veg menu (meat, prawns, chicken)
// or showed another dish. They are removed from saved menus too; photos the hotel added stay.
const wrongPhotos = ['1633945274405-b6c8069047b0', '1512058564366-18510be2db19', '1603133872878-684f208fb84b'];
export const isWrongPhoto = (food) => wrongPhotos.some((id) => food.image?.includes(id)) || (food.image?.includes('1601050690597-df0568f70950') && !/samosa/i.test(food.name));

export const restaurants = [
  { id: 'mahalaxmi', name: 'Shree Maha Lakshmi Tiffin Center', cuisine: 'South Indian · Tiffins · Meals · Pure Veg', rating: null, time: '20–30 min', fee: 25, offer: 'Branches: Aghapura · High Court · Budwel', image: IMG.idliVada },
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
    ['vegetable-biryani', 'Vegetable Biryani', 90, '', 'Rice cooked with mixed vegetables and biryani spices.', ['Basmati rice', 'Mixed vegetables', 'Onion', 'Mint', 'Biryani spices'], papad],
    ['curd-rice', 'Curd Rice', 80, IMG.whiteRice, 'Soft rice mixed with curd and a mustard–curry leaf tempering.', ['Rice', 'Curd', 'Mustard seeds', 'Curry leaves', 'Green chilli', 'Ginger'], papad],
    ['jeera-rice', 'Jeera Rice', 80, '', 'Rice tempered with cumin and ghee.', ['Rice', 'Cumin', 'Ghee', 'Coriander'], papad],
    ['lemon-rice', 'Lemon Rice', 80, '', 'Tangy rice with lemon, peanuts and curry leaves.', ['Rice', 'Lemon', 'Peanuts', 'Turmeric', 'Curry leaves', 'Green chilli'], papad],
    ['tomato-rice', 'Tomato Rice', 80, '', 'Rice cooked in a spiced tomato masala.', ['Rice', 'Tomato', 'Onion', 'Green chilli', 'Curry leaves', 'Spices'], papad],
    ['sambar-rice', 'Sambar Rice', 90, IMG.whiteRice, 'Rice cooked with lentils, vegetables and sambar spices.', ['Rice', 'Toor dal', 'Vegetables', 'Tamarind', 'Sambar powder'], papad],
    ['extra-papad', 'Extra Papad', 15, IMG.thali, 'A crisp papad to go with your meal.', ['Papad'], []],
  ],
  'Puri & Upma': [
    ['single-puri', 'Single Puri', 40, IMG.thali, 'One puri served with potato curry.', ['Wheat flour', 'Potato curry'], []],
    ['puri', 'Puri', 70, IMG.thali, 'Puris served with potato curry.', ['Wheat flour', 'Potato curry'], []],
    ['single-upma', 'Single Upma', 30, '', 'A small serving of upma.', ['Semolina (rava)', 'Onion', 'Green chilli', 'Curry leaves', 'Mustard seeds'], [freeSides[0]]],
    ['upma', 'Upma', 50, '', 'Savoury semolina upma with chutney.', ['Semolina (rava)', 'Onion', 'Green chilli', 'Curry leaves', 'Mustard seeds'], [freeSides[0]]],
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
    ['mysore-bhaji', 'Mysore Bhaji', 50, '', 'Soft, fluffy Mysore bhajis with chutney.', ['Maida', 'Curd', 'Rice flour', 'Green chilli', 'Ginger', 'Cumin', 'Curry leaves'], [freeSides[0]]],
    ['single-mysore-bhaji', 'Single Mysore Bhaji', 30, '', 'A small serving of Mysore bhaji.', ['Maida', 'Curd', 'Rice flour', 'Green chilli', 'Ginger', 'Cumin', 'Curry leaves'], [freeSides[0]]],
    ['tawa-mysore-bhaji', 'Tawa Mysore Bhaji', 100, '', 'Mysore bhaji tossed on the tawa with butter and spices.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices'], [freeSides[0]]],
    ['tawa-cheese-mysore-bhaji', 'Tawa Cheese Mysore Bhaji', 110, '', 'Tawa Mysore bhaji topped with cheese.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese'], [freeSides[0]]],
    ['tawa-paneer-mysore-bhaji', 'Tawa Paneer Mysore Bhaji', 110, '', 'Tawa Mysore bhaji with paneer.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices', 'Paneer'], [freeSides[0]]],
    ['tawa-cheese-paneer-mysore-bhaji', 'Tawa Cheese Paneer Mysore Bhaji', 120, '', 'Tawa Mysore bhaji with cheese and paneer.', ['Mysore bhaji', 'Butter', 'Onion', 'Tomato', 'Spices', 'Cheese', 'Paneer'], [freeSides[0]]],
  ],
  Uthapam: [
    ['uthapam', 'Uthapam', 80, IMG.plainDosa, 'Thick dosa topped with onion, tomato and chilli.', [BATTER, 'Onion', 'Tomato', 'Green chilli', 'Coriander', ...SIDES], freeSides],
    ['butter-uthapam', 'Butter Uthapam', 100, IMG.plainDosa, 'Uthapam cooked with butter.', [BATTER, 'Butter', 'Onion', 'Tomato', 'Green chilli', 'Coriander', ...SIDES], freeSides],
  ],
};

// Added in version 3: [id, name, price, image, description, ingredients, extras]. No image = a letter tile.
const chutney = [freeSides[0]];
const added = {
  Meals: [
    ['mini-meals', 'Mini Meals', 80, IMG.thali, 'A lighter plate with rice, dal, one curry and curd.', ['Rice', 'Dal', 'Vegetable curry', 'Curd'], papad],
    ['special-meals', 'Special Meals', 160, IMG.mealSpread, 'Full meals with a sweet, a fry and an extra curry.', ['Rice', 'Dal', 'Sambar', 'Rasam', 'Vegetable curries', 'Fry', 'Sweet', 'Curd'], papad],
    ['north-indian-thali', 'North Indian Thali', 170, IMG.thali, 'Chapatis, paneer curry, dal, rice and curd.', ['Chapati', 'Paneer curry', 'Dal', 'Rice', 'Curd'], papad],
  ],
  Rice: [
    ['pulihora', 'Pulihora', 70, '', 'Tamarind rice with peanuts and curry leaves.', ['Rice', 'Tamarind', 'Peanuts', 'Curry leaves'], papad],
    ['ven-pongal', 'Ven Pongal', 70, '', 'Rice and moong dal cooked soft with ghee and pepper.', ['Rice', 'Moong dal', 'Ghee', 'Black pepper', 'Cashew'], freeSides],
    ['bisibele-bath', 'Bisibele Bath', 90, '', 'Rice, dal and vegetables in a spiced masala.', ['Rice', 'Toor dal', 'Vegetables', 'Bisibele masala'], papad],
    ['veg-fried-rice', 'Veg Fried Rice', 100, '', 'Rice tossed with vegetables on a high flame.', ['Rice', 'Carrot', 'Beans', 'Capsicum', 'Spring onion'], []],
    ['paneer-fried-rice', 'Paneer Fried Rice', 130, '', 'Fried rice with paneer cubes.', ['Rice', 'Paneer', 'Vegetables'], []],
  ],
  'Puri & Upma': [
    ['tomato-upma', 'Tomato Upma', 55, '', 'Upma cooked with tomato.', ['Semolina (rava)', 'Tomato', 'Onion', 'Green chilli'], chutney],
    ['semiya-upma', 'Semiya Upma', 55, '', 'Vermicelli upma with vegetables.', ['Vermicelli', 'Onion', 'Vegetables', 'Curry leaves'], chutney],
    ['chole-bhature', 'Chole Bhature', 100, '', 'Two bhature with spicy chickpea curry.', ['Maida', 'Chickpeas', 'Onion', 'Spices'], []],
  ],
  Dosa: [
    ['rava-dosa', 'Rava Dosa', 70, IMG.plainDosa, 'Thin, lacy semolina dosa.', ['Semolina (rava)', 'Rice flour', 'Cumin', ...SIDES], freeSides],
    ['onion-rava-dosa', 'Onion Rava Dosa', 80, IMG.plainDosa, 'Rava dosa with chopped onion.', ['Semolina (rava)', 'Rice flour', 'Onion', ...SIDES], freeSides],
    ['rava-masala-dosa', 'Rava Masala Dosa', 90, IMG.masalaDosa, 'Rava dosa filled with potato masala.', ['Semolina (rava)', 'Potato masala', ...SIDES], freeSides],
    ['ghee-dosa', 'Ghee Dosa', 80, IMG.plainDosa, 'Crisp dosa roasted in ghee.', [BATTER, 'Ghee', ...SIDES], freeSides],
    ['ghee-karam-dosa', 'Ghee Karam Dosa', 90, IMG.masalaDosa, 'Ghee dosa spread with red chilli paste.', [BATTER, 'Ghee', 'Red chilli paste', ...SIDES], freeSides],
    ['mysore-masala-dosa', 'Mysore Masala Dosa', 90, IMG.masalaDosa, 'Masala dosa with spicy red chutney.', [BATTER, 'Red chutney', 'Potato masala', ...SIDES], freeSides],
    ['paper-dosa', 'Paper Dosa', 90, IMG.plainDosa, 'Extra long, extra thin crisp dosa.', [BATTER, ...SIDES], freeSides],
    ['set-dosa', 'Set Dosa', 70, IMG.dosaChutney, 'Three soft, spongy dosas.', [BATTER, ...SIDES], freeSides],
    ['pesarattu', 'Pesarattu', 70, IMG.dosaChutney, 'Green gram dosa with ginger chutney.', ['Green gram', 'Ginger', 'Green chilli', 'Onion'], freeSides],
    ['upma-pesarattu', 'Upma Pesarattu', 90, IMG.dosaChutney, 'Pesarattu filled with upma.', ['Green gram', 'Upma', 'Ginger', 'Onion'], freeSides],
  ],
  Idly: [
    ['ghee-idly', 'Ghee Idly', 70, IMG.idli, 'Idlis topped with ghee.', [BATTER, 'Ghee', ...SIDES], freeSides],
    ['ghee-karam-idly', 'Ghee Karam Idly', 80, IMG.idli, 'Idlis with ghee and spice powder.', [BATTER, 'Ghee', 'Karampodi (spice powder)'], freeSides],
    ['button-idly', 'Button Idly in Sambar', 80, IMG.idliVada, 'Mini idlis floating in sambar.', [BATTER, 'Sambar', 'Ghee'], freeSides],
    ['rava-idly', 'Rava Idly', 70, IMG.idli, 'Steamed semolina idlis with cashew.', ['Semolina (rava)', 'Curd', 'Cashew', ...SIDES], freeSides],
  ],
  Wada: [
    ['curd-wada', 'Curd Wada', 70, IMG.idliVada, 'Wadas soaked in seasoned curd.', ['Urad dal', 'Curd', 'Mustard seeds', 'Curry leaves'], []],
    ['masala-wada', 'Masala Wada', 50, '', 'Crunchy chana dal wadas.', ['Chana dal', 'Onion', 'Green chilli', 'Curry leaves'], chutney],
    ['rasam-wada', 'Rasam Wada', 60, IMG.idliVada, 'Wadas soaked in peppery rasam.', ['Urad dal', 'Rasam'], []],
  ],
  Uthapam: [
    ['onion-uthapam', 'Onion Uthapam', 90, IMG.plainDosa, 'Thick dosa loaded with onion.', [BATTER, 'Onion', 'Green chilli', ...SIDES], freeSides],
    ['cheese-uthapam', 'Cheese Uthapam', 120, IMG.plainDosa, 'Uthapam topped with cheese.', [BATTER, 'Cheese', 'Onion', 'Tomato', ...SIDES], freeSides],
  ],
  'Chapati & Curries': [
    ['chapati', 'Chapati (2 pcs)', 50, '', 'Two chapatis with vegetable curry.', ['Wheat flour', 'Vegetable curry'], []],
    ['parotta', 'Parotta (2 pcs)', 60, '', 'Two layered parottas with kurma.', ['Maida', 'Vegetable kurma'], []],
    ['veg-kurma', 'Veg Kurma', 80, '', 'Mixed vegetables in a coconut gravy.', ['Mixed vegetables', 'Coconut', 'Spices'], []],
    ['dal-fry', 'Dal Fry', 90, '', 'Toor dal tempered with garlic and cumin.', ['Toor dal', 'Garlic', 'Cumin', 'Onion'], []],
    ['paneer-butter-masala', 'Paneer Butter Masala', 150, '', 'Paneer in a creamy tomato gravy.', ['Paneer', 'Tomato', 'Butter', 'Cream'], []],
  ],
  Snacks: [
    ['mirchi-bajji', 'Mirchi Bajji', 40, '', 'Stuffed green chillies fried in gram flour batter.', ['Green chilli', 'Gram flour'], chutney],
    ['aloo-bajji', 'Aloo Bajji', 40, '', 'Potato slices fried in gram flour batter.', ['Potato', 'Gram flour'], chutney],
    ['onion-pakoda', 'Onion Pakoda', 50, '', 'Crunchy onion fritters.', ['Onion', 'Gram flour', 'Curry leaves'], chutney],
    ['punugulu', 'Punugulu', 50, '', 'Small round fritters made from dosa batter.', [BATTER, 'Onion', 'Green chilli'], chutney],
    ['aloo-bonda', 'Aloo Bonda', 40, '', 'Potato masala balls in gram flour batter.', ['Potato', 'Gram flour'], chutney],
    ['samosa', 'Samosa (2 pcs)', 40, IMG.samosa, 'Crisp pastry filled with spiced potato.', ['Maida', 'Potato', 'Peas'], chutney],
  ],
  Sweets: [
    ['rava-kesari', 'Rava Kesari', 40, '', 'Semolina sweet with ghee and cashew.', ['Semolina (rava)', 'Sugar', 'Ghee', 'Cashew'], []],
    ['gulab-jamun', 'Gulab Jamun (2 pcs)', 50, '', 'Milk dumplings in sugar syrup.', ['Khoya', 'Sugar', 'Cardamom'], []],
    ['semiya-payasam', 'Semiya Payasam', 50, '', 'Vermicelli cooked in sweet milk.', ['Vermicelli', 'Milk', 'Sugar', 'Cashew'], []],
    ['mysore-pak', 'Mysore Pak', 30, '', 'Ghee-rich gram flour sweet.', ['Gram flour', 'Ghee', 'Sugar'], []],
    ['double-ka-meetha', 'Double Ka Meetha', 60, '', 'Hyderabadi bread pudding.', ['Bread', 'Milk', 'Sugar', 'Dry fruits'], []],
  ],
  Drinks: [
    ['filter-coffee', 'Filter Coffee', 25, '', 'Strong decoction with hot milk.', ['Coffee', 'Milk', 'Sugar'], []],
    ['tea', 'Tea', 15, '', 'Hot milk tea.', ['Tea', 'Milk', 'Sugar'], []],
    ['ginger-tea', 'Ginger Tea', 20, '', 'Tea brewed with fresh ginger.', ['Tea', 'Milk', 'Ginger', 'Sugar'], []],
    ['badam-milk', 'Badam Milk', 40, '', 'Milk with almond and saffron, hot or cold.', ['Milk', 'Almond', 'Saffron', 'Sugar'], []],
    ['boost', 'Boost', 30, '', 'Hot Boost with milk.', ['Milk', 'Malt drink powder'], []],
    ['buttermilk', 'Buttermilk', 20, '', 'Spiced buttermilk.', ['Curd', 'Ginger', 'Curry leaves', 'Salt'], []],
    ['sweet-lassi', 'Sweet Lassi', 50, '', 'Thick sweet curd drink.', ['Curd', 'Sugar'], []],
    ['lime-soda', 'Lime Soda', 40, '', 'Fresh lime with soda, sweet or salt.', ['Lime', 'Soda'], []],
    ['water-bottle', 'Water Bottle 1 L', 20, '', 'Packaged drinking water.', ['Water'], []],
  ],
  'Extras & Sides': [
    ['extra-dal', 'Extra Dal', 30, '', 'A cup of dal.', ['Toor dal'], []],
    ['extra-rice', 'Extra Rice', 30, IMG.whiteRice, 'A bowl of steamed rice.', ['Rice'], []],
    ['extra-curd', 'Curd Cup', 20, '', 'A cup of fresh curd.', ['Curd'], []],
    ['extra-puri', 'Extra Puri (1 pc)', 20, '', 'One extra puri.', ['Wheat flour'], []],
    ['parcel-box', 'Parcel Box', 10, '', 'Packing box for parcels.', [], []],
  ],
};

const toFoods = (list, addedIn) => Object.entries(list).flatMap(([category, items]) => items.map(([id, name, price, image, description, ingredients, addons]) => ({
  id, restaurantId: 'mahalaxmi', name, category, price, rating: null, veg: true, description, image,
  ingredients, addons: addons.map((a) => ({ ...a })), spiceOptions: false, addedIn, available: addedIn === 2,
})));

const everything = [...toFoods(menu, 2), ...toFoods(added, 3)];
const order = [...new Set(everything.map((f) => f.category))];
export const foods = everything.sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));

// Kept for older saved data: ingredients/add-ons by dish id.
export const foodExtras = Object.fromEntries(foods.map((f) => [f.id, { ingredients: f.ingredients, addons: f.addons, spiceOptions: f.spiceOptions }]));
