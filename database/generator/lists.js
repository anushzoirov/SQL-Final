// =====================================================================
// lists.js — word lists the generator builds realistic data from:
// Kazakh and Russian names, email domains, phone operators, city
// weights, company name parts and text templates per industry.
// =====================================================================

const MALE_FIRST = [
  'Nurlan', 'Yerlan', 'Askar', 'Daulet', 'Bauyrzhan', 'Arman', 'Timur', 'Azamat', 'Nursultan', 'Serik',
  'Kanat', 'Marat', 'Ruslan', 'Aibek', 'Didar', 'Olzhas', 'Zhandos', 'Yerzhan', 'Dauren', 'Almas',
  'Bekzat', 'Galym', 'Ilyas', 'Madi', 'Miras', 'Nurbol', 'Rustem', 'Sanzhar', 'Talgat', 'Yersultan',
  'Alikhan', 'Abylai', 'Adilet', 'Akhmet', 'Batyr', 'Beibit', 'Chingiz', 'Damir', 'Erasyl', 'Kairat',
  'Mukhtar', 'Nurzhan', 'Samat', 'Temirlan', 'Ulan', 'Zhanibek', 'Aidos', 'Aslan', 'Dias', 'Erbol',
  'Alexey', 'Dmitry', 'Sergey', 'Andrey', 'Pavel', 'Maxim', 'Igor', 'Viktor', 'Denis', 'Artem',
];

const FEMALE_FIRST = [
  'Aigerim', 'Dana', 'Aruzhan', 'Madina', 'Kamila', 'Asel', 'Dinara', 'Saule', 'Gulnara', 'Zhanna',
  'Aliya', 'Ainur', 'Akmaral', 'Assel', 'Balnur', 'Diana', 'Gaukhar', 'Inkar', 'Karlygash', 'Laura',
  'Meruyert', 'Moldir', 'Nazerke', 'Nurgul', 'Raushan', 'Saltanat', 'Togzhan', 'Tomiris', 'Zarina', 'Zhuldyz',
  'Aida', 'Ayaulym', 'Bota', 'Dariga', 'Elmira', 'Indira', 'Kuralai', 'Lyazzat', 'Malika', 'Sabina',
  'Olga', 'Elena', 'Natalia', 'Irina', 'Anna', 'Yulia', 'Svetlana', 'Ekaterina', 'Maria', 'Tatiana',
];

// Male surname forms; the female form adds "a" (Nurlanov → Nurlanova)
const SURNAMES = [
  'Nurlanov', 'Abdrakhmanov', 'Akhmetov', 'Baimukhanov', 'Dzhaksybekov', 'Yesenov', 'Zhaksylykov', 'Ibraev',
  'Kassymov', 'Mukhametov', 'Nazarbekov', 'Omarov', 'Rakhimov', 'Sadykov', 'Seitkaliev', 'Smagulov',
  'Suleimenov', 'Tokayev', 'Utegenov', 'Yerzhanov', 'Zhumabayev', 'Abenov', 'Aitkulov', 'Baimenov',
  'Dosmukhamedov', 'Iskakov', 'Kenzhebekov', 'Kuanyshev', 'Mamyrov', 'Myrzakhmetov', 'Nurpeisov', 'Orazbayev',
  'Sarsenbayev', 'Tulegenov', 'Umbetov', 'Zhakupov', 'Karimov', 'Bekov', 'Serikbayev', 'Temirkhanov',
  'Amanov', 'Askarov', 'Beisenov', 'Yessimov', 'Khamitov', 'Kurmanov', 'Shaikenov', 'Tleuov',
  'Ivanov', 'Petrov', 'Smirnov', 'Kuznetsov', 'Popov', 'Volkov', 'Morozov', 'Pavlov', 'Fedorov', 'Gurkin',
];

// Fathers' names for patronymics (Nurlan → Nurlanovich / Nurlanovna)
const FATHER_NAMES = [
  'Nurlan', 'Serik', 'Kanat', 'Marat', 'Yerlan', 'Askar', 'Bolat', 'Talgat', 'Murat', 'Kairat',
  'Erbol', 'Galym', 'Zhanat', 'Asylbek', 'Bakhyt', 'Daulet', 'Amangeldy', 'Yermek', 'Mukhtar', 'Samat',
];
const RUSSIAN_FATHER_NAMES = ['Ivan', 'Sergey', 'Viktor', 'Pavel', 'Nikolay', 'Alexander', 'Vladimir', 'Mikhail', 'Petr', 'Oleg'];

const RUSSIAN_SURNAMES = new Set(['Ivanov', 'Petrov', 'Smirnov', 'Kuznetsov', 'Popov', 'Volkov', 'Morozov', 'Pavlov', 'Fedorov', 'Gurkin']);
const RUSSIAN_FIRST = new Set(['Alexey', 'Dmitry', 'Sergey', 'Andrey', 'Pavel', 'Maxim', 'Igor', 'Viktor', 'Denis', 'Artem',
  'Olga', 'Elena', 'Natalia', 'Irina', 'Anna', 'Yulia', 'Svetlana', 'Ekaterina', 'Maria', 'Tatiana']);

const EMAIL_DOMAINS = [
  ['gmail.com', 40], ['mail.ru', 25], ['mail.kz', 10], ['yandex.kz', 8], ['inbox.ru', 5],
  ['list.ru', 4], ['outlook.com', 5], ['icloud.com', 3],
];

// Kazakhstan mobile operator codes (+7 7XX ...)
const PHONE_CODES = ['700', '701', '702', '705', '707', '708', '747', '771', '775', '776', '777', '778'];

// city id → weight (bigger cities have more users and companies). Ids match 01_lookups.sql.
const CITY_WEIGHTS = [
  [1, 28], [2, 22], [3, 10], [4, 6], [5, 1.5], [6, 0.8], [7, 4], [8, 2.5], [9, 3], [10, 1],
  [11, 3], [12, 0.6], [13, 2], [14, 3], [15, 2.5], [16, 0.8], [17, 1.5], [18, 2], [19, 1.5], [20, 2.5],
  [21, 0.6], [22, 1.5], [23, 0.5], [24, 1.5], [25, 0.5], [26, 1.5], [27, 1.2], [28, 1], [29, 0.8], [30, 0.5],
];
const CITY_NAMES = {
  1: 'Almaty', 2: 'Astana', 3: 'Shymkent', 4: 'Karaganda', 5: 'Temirtau', 6: 'Balkhash', 7: 'Aktobe', 8: 'Taraz',
  9: 'Pavlodar', 10: 'Ekibastuz', 11: 'Oskemen', 12: 'Ridder', 13: 'Semey', 14: 'Atyrau', 15: 'Kostanay', 16: 'Rudny',
  17: 'Kyzylorda', 18: 'Oral', 19: 'Petropavl', 20: 'Aktau', 21: 'Zhanaozen', 22: 'Turkistan', 23: 'Kentau',
  24: 'Kokshetau', 25: 'Stepnogorsk', 26: 'Taldykorgan', 27: 'Konaev', 28: 'Kaskelen', 29: 'Zhezkazgan', 30: 'Satbayev',
};

const INDUSTRY_WEIGHTS = [
  ['food', 16], ['tech', 14], ['retail', 12], ['health', 9], ['education', 9],
  ['agriculture', 9], ['construction', 8], ['logistics', 8], ['tourism', 8], ['energy', 7],
];

// First word of a company name: Kazakh words and place names
const NAME_PREFIXES = [
  'Altyn', 'Ak', 'Kok', 'Nur', 'Saryarka', 'Tulpar', 'Dala', 'Aspan', 'Kun', 'Zhuldyz', 'Baiterek', 'Shanyrak',
  'Alatau', 'Tengri', 'Arman', 'Bereke', 'Kazyna', 'Aral', 'Kaspi', 'Turan', 'Sunkar', 'Berkut', 'Jibek', 'Arai',
  'Erkin', 'Samruk', 'Ulytau', 'Shalkar', 'Bayan', 'Kokzhiek', 'Otau', 'Esil', 'Ile', 'Syr', 'Zhaiyk', 'Tobyl',
  'Atameken', 'Kemel', 'Daryn', 'Senim', 'Bilim', 'Zhasyl', 'Kumis', 'Temir', 'Sapa', 'Orda', 'Kyran', 'Aksai',
  'Medeu', 'Burabay', 'Kolsai', 'Charyn', 'Steppe', 'Silk Road', 'Nomad', 'Yurta', 'Qala', 'Bastau',
];

// Per industry: name endings, what they sell, to whom, and text templates.
// {city}, {n}, {pct}, {years} are filled in by the generator.
const INDUSTRIES = {
  food: {
    endings: ['Kitchen', 'Foods', 'Bakery', 'Coffee', 'Grill', 'Café', 'Catering', 'Dairy', 'Meat', 'Tea House'],
    products: ['home-style lunches', 'fresh bread and baursak', 'specialty coffee', 'halal ready meals', 'farm dairy', 'Kazakh street food', 'healthy breakfasts', 'frozen manti and pelmeni'],
    audiences: ['offices', 'families', 'students', 'cafés and hotels', 'schools', 'busy parents'],
    descriptions: [
      '{Name} makes {product} in a central kitchen in {city} and delivers to {n} regular clients. Repeat orders make up most of the revenue, and margins have been steady for {years} years.',
      'Started in {city}, {Name} sells {product} through its own outlets and delivery apps. Sales grew {pct}% last year, and the team wants to open new points of sale in two more districts.',
      '{Name} supplies {product} to {audience} in {city}. Contracts renew yearly, and the company has a waiting list of new clients it cannot serve with its current equipment.',
    ],
    funds: ['A second kitchen, two refrigerated vans and an online ordering system.', 'New ovens and packaging line to double daily output.', 'Three new outlets in shopping centres and a delivery fleet.', 'Equipment upgrade and a franchise package for other cities.'],
  },
  tech: {
    endings: ['Tech', 'Soft', 'Labs', 'Digital', 'Cloud', 'AI', 'Systems', 'Pay', 'Data', 'App'],
    products: ['accounting software', 'a booking platform', 'an HR app', 'a CRM for small shops', 'payment terminals', 'delivery tracking software', 'an online-learning platform', 'cybersecurity services'],
    audiences: ['small businesses', 'clinics', 'restaurants', 'logistics companies', 'schools', 'retail chains'],
    descriptions: [
      '{Name} builds {product} for {audience} in Kazakhstan. It has {n} paying customers on monthly subscriptions, and revenue grew {pct}% over the last year.',
      'Based in {city}, {Name} develops {product}. The product is used by {n} companies, and churn is low because it replaces paper work and spreadsheets.',
      '{Name} offers {product} with Kazakh and Russian interfaces, built for {audience}. The team of engineers has worked together for {years} years.',
    ],
    funds: ['Hiring four developers and a sales team for Astana and Shymkent.', 'Marketing, a mobile app and integration with Kaspi and banks.', 'Expanding to Uzbekistan and Kyrgyzstan and building an AI module.', 'Servers, security certification and two new enterprise sales managers.'],
  },
  retail: {
    endings: ['Store', 'Market', 'Atelier', 'Fashion', 'Shop', 'Boutique', 'Home', 'Style', 'Mart', 'Wear'],
    products: ['clothing with Kazakh ornaments', 'children\'s clothes', 'home textiles', 'handmade leather goods', 'cosmetics', 'household goods', 'sportswear', 'jewellery'],
    audiences: ['young professionals', 'families', 'tourists', 'online shoppers', 'brides and grooms', 'gift buyers'],
    descriptions: [
      '{Name} designs and sells {product} through its store in {city} and online. About {pct}% of sales now come from the internet, mostly through Kaspi and Instagram.',
      '{Name} runs {n} shops selling {product} to {audience}. Each shop paid back its investment within two years.',
      'Founded in {city}, {Name} produces {product} in its own workshop. Orders exceed what the workshop can make, especially before holidays.',
    ],
    funds: ['A second workshop, new sewing machines and stock for the season.', 'Two new stores and a warehouse for online orders.', 'Opening a flagship store in Almaty and a new website.', 'Raw materials, a photo studio and marketplace advertising.'],
  },
  health: {
    endings: ['Clinic', 'Med', 'Dental', 'Pharmacy', 'Lab', 'Care', 'Health', 'Vision', 'Rehab', 'Diagnostics'],
    products: ['dental care', 'family medicine', 'lab tests', 'physiotherapy', 'eye care', 'a pharmacy chain', 'home nursing', 'diagnostic imaging'],
    audiences: ['families', 'elderly patients', 'corporate clients', 'athletes', 'children', 'insured patients'],
    descriptions: [
      '{Name} provides {product} in {city} and serves about {n} patients a month. Most patients come back, and corporate insurance contracts bring a steady base.',
      '{Name} operates {product} for {audience}. The clinic has been fully booked for {years} years and has outgrown its premises.',
      'Licensed and based in {city}, {Name} offers {product}. Revenue grew {pct}% last year thanks to new equipment and online booking.',
    ],
    funds: ['A second clinic with four treatment rooms and new equipment.', 'Modern diagnostic equipment and staff training.', 'Three new pharmacies in residential districts.', 'Renovation, an X-ray room and an online booking system.'],
  },
  education: {
    endings: ['Academy', 'School', 'Edu', 'Learning', 'Kids', 'Lab', 'Courses', 'Mektep', 'Center', 'Club'],
    products: ['robotics classes', 'English courses', 'exam preparation', 'coding courses', 'a private kindergarten', 'math clubs', 'professional training', 'online lessons'],
    audiences: ['schoolchildren', 'students', 'adults changing careers', 'parents', 'companies', 'teachers'],
    descriptions: [
      '{Name} runs {product} for {audience} in {city}, with about {n} students enrolled. Parents renew monthly, and the waiting list keeps growing.',
      '{Name} teaches {product} in Kazakh, Russian and English. Its graduates\' exam results are {pct}% above the city average.',
      'Since its start {years} years ago, {Name} has grown into a network of classrooms in {city} offering {product}.',
    ],
    funds: ['Three new classrooms, kits and teacher training.', 'An online platform and a second branch.', 'Licensing the program to franchise partners in other cities.', 'Renovating a new building and buying equipment.'],
  },
  agriculture: {
    endings: ['Agro', 'Farm', 'Greenhouse', 'Fields', 'Organic', 'Harvest', 'Livestock', 'Honey', 'Grain', 'Garden'],
    products: ['greenhouse vegetables', 'grain', 'beef cattle', 'honey', 'dairy cattle', 'animal feed', 'berries', 'organic flour'],
    audiences: ['supermarket chains', 'restaurants', 'processing plants', 'export buyers', 'local markets', 'bakeries'],
    descriptions: [
      '{Name} grows {product} near {city} and sells to {audience}. Long-term contracts cover most of the harvest, and yields rose {pct}% after new irrigation.',
      '{Name} is a family farm producing {product} on {n} hectares. Demand from {audience} is higher than current output.',
      'Based in the {city} area, {Name} produces {product} year-round. The farm has operated profitably for {years} years.',
    ],
    funds: ['A new greenhouse block and drip irrigation.', 'Tractors, a storage facility and seeds for the next season.', 'Expanding the herd and building a modern barn.', 'A processing line so the farm can sell packaged products.'],
  },
  construction: {
    endings: ['Build', 'Stroy', 'Construction', 'Home', 'Design', 'Materials', 'Engineering', 'Interiors', 'Development', 'Works'],
    products: ['energy-efficient houses', 'concrete blocks', 'renovation services', 'windows and doors', 'interior design', 'roofing', 'modular buildings', 'road repair'],
    audiences: ['private homeowners', 'developers', 'municipal contracts', 'businesses', 'young families', 'farms'],
    descriptions: [
      '{Name} builds {product} for {audience} in the {city} region. The order book is full for the next eight months.',
      '{Name} manufactures {product} and supplies {n} construction sites. Margins are healthy because materials are produced locally.',
      'Working in {city} for {years} years, {Name} offers {product}. Revenue grew {pct}% last year.',
    ],
    funds: ['New production equipment and a second crew.', 'A factory extension and delivery trucks.', 'Working capital for larger contracts and machinery.', 'A showroom and a design software licence.'],
  },
  logistics: {
    endings: ['Logistics', 'Cargo', 'Express', 'Trans', 'Delivery', 'Freight', 'Courier', 'Fleet', 'Warehouse', 'Route'],
    products: ['same-day delivery', 'refrigerated transport', 'warehouse services', 'cross-border freight', 'courier services', 'last-mile delivery', 'moving services', 'cargo to China'],
    audiences: ['online shops', 'pharmacies', 'food producers', 'importers', 'marketplaces', 'factories'],
    descriptions: [
      '{Name} offers {product} for {audience} from its base in {city}. It handles about {n} deliveries a day with a {pct}% on-time rate.',
      '{Name} runs {product} with its own fleet of vans and trucks. Its clients sign yearly contracts.',
      'For {years} years, {Name} has provided {product} across Kazakhstan, and demand doubled with the growth of online shopping.',
    ],
    funds: ['Ten new vans and a route-planning system.', 'A new warehouse near the ring road.', 'Refrigerated trucks and a cold storage room.', 'Opening hubs in two more cities.'],
  },
  tourism: {
    endings: ['Travel', 'Tours', 'Hotel', 'Guesthouse', 'Adventures', 'Resort', 'Trips', 'Camp', 'Hostel', 'Expeditions'],
    products: ['mountain tours', 'a guesthouse', 'eco-tourism trips', 'city tours', 'a glamping site', 'horse-riding tours', 'ski tours', 'a boutique hotel'],
    audiences: ['foreign tourists', 'local families', 'corporate groups', 'students', 'adventure travellers', 'weekend visitors'],
    descriptions: [
      '{Name} organises {product} for {audience} from {city}. It hosted about {n} guests last season, and many came back.',
      '{Name} operates {product} near {city}. Occupancy is above {pct}% in high season, and bookings come through international platforms.',
      'Founded {years} years ago, {Name} offers {product} with local guides who speak English and Russian.',
    ],
    funds: ['Ten new guest rooms and a restaurant.', 'Vehicles, camping equipment and an online booking site.', 'Glamping domes and a solar power system.', 'Marketing abroad and new tour routes.'],
  },
  energy: {
    endings: ['Solar', 'Energy', 'Power', 'Wind', 'Electric', 'Green', 'Heat', 'Light', 'Volt', 'Grid'],
    products: ['rooftop solar panels', 'energy-efficient heating', 'EV charging stations', 'LED lighting', 'small wind turbines', 'battery storage', 'energy audits', 'solar water heaters'],
    audiences: ['farms', 'small factories', 'homeowners', 'shopping centres', 'schools', 'municipalities'],
    descriptions: [
      '{Name} installs {product} for {audience} in the {city} region. Clients cut energy bills by about {pct}%, with payback in three to five years.',
      '{Name} has completed {n} projects with {product}. Its installers are certified and offer a long warranty.',
      'Based in {city}, {Name} has offered {product} for {years} years. Demand grows as electricity prices rise.',
    ],
    funds: ['Equipment stock and two installation teams.', 'A demonstration centre and partnerships with banks for client loans.', 'Twenty charging stations along major highways.', 'Expanding to the northern regions.'],
  },
};

const TAGLINE_TEMPLATES = [
  '{Product} for {audience} in {city}',
  '{Product} for {audience}',
  '{Product} in {city}',
  'Affordable {product} for {audience}',
  '{city}\'s favourite {product}',
];

module.exports = {
  MALE_FIRST, FEMALE_FIRST, SURNAMES, FATHER_NAMES, RUSSIAN_FATHER_NAMES, RUSSIAN_SURNAMES, RUSSIAN_FIRST,
  EMAIL_DOMAINS, PHONE_CODES, CITY_WEIGHTS, CITY_NAMES, INDUSTRY_WEIGHTS, NAME_PREFIXES,
  INDUSTRIES, TAGLINE_TEMPLATES,
};
