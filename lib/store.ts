export const categories = {
  consoles: {"en": "Consoles", "fr": "Consoles de jeux", "ar": "أجهزة الألعاب"},
  games: {"en": "Video games", "fr": "Jeux vidéo", "ar": "ألعاب الفيديو"},
  pc: {"en": "Gaming PCs & components", "fr": "PC gaming et composants", "ar": "حواسيب الألعاب ومكوّناتها"},
  peripherals: {"en": "Peripherals & accessories", "fr": "Périphériques et accessoires", "ar": "الأجهزة الطرفية والملحقات"},
  cards: {"en": "Gift cards & subscriptions", "fr": "Cartes prépayées et abonnements", "ar": "البطاقات والاشتراكات"},
  setup: {"en": "Furniture & setup", "fr": "Mobilier et aménagement", "ar": "الأثاث وتجهيزات اللعب"},
  merch: {"en": "Collectibles & merchandise", "fr": "Produits dérivés", "ar": "المقتنيات والمنتجات التذكارية"},
} as const;
export type Category = keyof typeof categories;

export const products: { id: string; title: string; platform: string; cents: number; category: Category; image: string }[] = [
  {"id": "ps3", "title": "PlayStation 3", "platform": "Sony", "cents": 11900, "category": "consoles", "image": "/products/PS3.webp"},
  {"id": "playstation-5", "title": "PlayStation 5", "platform": "Sony", "cents": 49900, "category": "consoles", "image": "/products/PlayStation_5.webp"},
  {"id": "playstation-4", "title": "PlayStation 4", "platform": "Sony", "cents": 19900, "category": "consoles", "image": "/products/PlayStation_4.webp"},
  {"id": "xbox-x", "title": "Xbox Series X", "platform": "Microsoft", "cents": 49900, "category": "consoles", "image": "/products/Xbox_X.webp"},
  {"id": "xbox-s", "title": "Xbox Series S", "platform": "Microsoft", "cents": 29900, "category": "consoles", "image": "/products/Xbox_S.webp"},
  {"id": "nintendo-switch", "title": "Nintendo Switch", "platform": "Nintendo", "cents": 27900, "category": "consoles", "image": "/products/Nintendo_Switch.webp"},
  {"id": "switch-oled", "title": "Nintendo Switch OLED", "platform": "Nintendo", "cents": 32900, "category": "consoles", "image": "/products/Switch_OLED.webp"},
  {"id": "steam-deck", "title": "Steam Deck", "platform": "Valve", "cents": 41900, "category": "consoles", "image": "/products/Steam_Deck.webp"},
  {"id": "game-boy", "title": "Game Boy", "platform": "Nintendo", "cents": 8900, "category": "consoles", "image": "/products/Game_Boy.webp"},
  {"id": "mario-64", "title": "Super Mario 64", "platform": "Nintendo 64", "cents": 3999, "category": "games", "image": "/products/Mario_64.webp"},
  {"id": "portal-2", "title": "Portal 2", "platform": "Steam · PC", "cents": 999, "category": "games", "image": "/products/Portal_2.webp"},
  {"id": "stardew-valley", "title": "Stardew Valley", "platform": "Steam · PC / Mac", "cents": 1399, "category": "games", "image": "/products/Stardew_Valley.webp"},
  {"id": "gaming-computer", "title": "MSI Gaming PC", "platform": "MSI", "cents": 119900, "category": "pc", "image": "/products/Gaming_computer.webp"},
  {"id": "geforce-rtx-3080", "title": "GeForce RTX 3090 Founders Edition", "platform": "NVIDIA", "cents": 69900, "category": "pc", "image": "/products/RTX_3090.webp"},
  {"id": "solid-state-drive", "title": "SSD NVMe", "platform": "M.2 · PCIe", "cents": 7499, "category": "pc", "image": "/products/Solid-state_drive.webp"},
  {"id": "dualsense", "title": "DualSense", "platform": "PS5", "cents": 6999, "category": "peripherals", "image": "/products/DualSense.webp"},
  {"id": "joycon", "title": "Joy-Con", "platform": "Nintendo Switch", "cents": 6999, "category": "peripherals", "image": "/products/JoyCon.webp"},
  {"id": "nintendo-pro", "title": "Nintendo Switch Pro Controller", "platform": "Nintendo Switch", "cents": 5999, "category": "peripherals", "image": "/products/Nintendo_Pro.webp"},
  {"id": "gamecube-controller", "title": "GameCube Controller", "platform": "Nintendo GameCube", "cents": 3499, "category": "peripherals", "image": "/products/GameCube_controller.webp"},
  {"id": "gift", "title": "Steam Wallet · 20 €", "platform": "Steam", "cents": 2000, "category": "cards", "image": "/products/Gift.webp"},
  {"id": "switch-online", "title": "Nintendo Switch Online · 12 M", "platform": "Nintendo Switch", "cents": 1999, "category": "cards", "image": "/products/Switch_Online.webp"},
  {"id": "gaming-chair", "title": "Gaming Chair", "platform": "Setup", "cents": 17900, "category": "setup", "image": "/products/Gaming_chair.webp"},
  {"id": "cockpit", "title": "Sparco Pro Fighter", "platform": "Sim racing", "cents": 64900, "category": "setup", "image": "/products/Cockpit.webp"},
  {"id": "switch-dock", "title": "Nintendo Switch Dock", "platform": "Nintendo Switch", "cents": 6999, "category": "setup", "image": "/products/Switch_dock.webp"},
  {"id": "mario-amiibo", "title": "Mario amiibo", "platform": "Super Smash Bros.", "cents": 1599, "category": "merch", "image": "/products/Mario_amiibo.webp"},
  {"id": "link-amiibo", "title": "Link amiibo", "platform": "Super Smash Bros.", "cents": 1599, "category": "merch", "image": "/products/Link_amiibo.webp"},
];

export const storeText = {
 en: {
  navTargets:"Catalog", navStory:"Buying guide", navShare:'Demo orders', heroEyebrow:'GAMESTORE · VIDEO GAMES', heroTitle:"Build your next setup.", heroCopy:"Shop consoles, games and gear for your gaming space.", heroCta:'Play brick breaker', heroLink:"Browse products", heroArt:"3D game controller turning on a glowing pedestal", cardsEyebrow:'GAME STORE', cardsTitle:"Gaming catalog", cardsCopy:"Choose a category to explore the products. Prices are for the demo store.", storyEyebrow:"BUYING GUIDE", storyTitle:"Choose the right platform.", storyCopy:"Check the platform below each product before adding it to your cart. A Steam code is redeemed on Steam, while a Nintendo 64 cartridge needs a compatible console.", shareTitle:'Try a demo order.', shareCopy:'Review your items and quantities. This demo order includes no payment, shipment or digital code.', shareButton:'Browse the catalog', footer:'GameStore · Video game store', cart:'Cart', add:'Add to cart', empty:'Your cart is empty.', remove:'Remove', total:'Total', confirm:'Confirm demo order', done:'Demo order confirmed', close:'Close', quantity:'Quantity', demo:'Demo checkout', saved:'Added to cart', all:"All products"
 },
 fr: {
  navTargets:"Catalogue", navStory:"Guide d’achat", navShare:'Commande démo', heroEyebrow:'BOUTIQUE GAMESTORE', heroTitle:"Compose ton espace gaming.", heroCopy:"Découvre les consoles, les jeux et le matériel pour ton espace de jeu.", heroCta:'Jouer au casse-briques', heroLink:"Voir les produits", heroArt:"Manette de jeu en 3D qui tourne sur un socle lumineux", cardsEyebrow:'LA BOUTIQUE', cardsTitle:"Le catalogue gaming", cardsCopy:"Choisis une catégorie pour découvrir les articles. Les prix sont ceux de la boutique démo.", storyEyebrow:"GUIDE D’ACHAT", storyTitle:"Choisis la bonne plateforme.", storyCopy:"Vérifie la plateforme sous chaque article avant de l’ajouter au panier. Une clé Steam s’active sur Steam, tandis qu’une cartouche Nintendo 64 nécessite une console compatible.", shareTitle:'Essaie une commande démo.', shareCopy:'Vérifie tes articles et leurs quantités. La commande est simulée, sans débit, livraison ni envoi de code.', shareButton:'Explorer le catalogue', footer:'GameStore · Boutique de jeux vidéo', cart:'Panier', add:'Ajouter au panier', empty:'Ton panier est vide.', remove:'Retirer', total:'Total', confirm:'Confirmer la commande démo', done:'Commande démo confirmée', close:'Fermer', quantity:'Quantité', demo:'Commande simulée', saved:'Ajouté au panier', all:"Tous les produits"
 },
 ar: {
  navTargets:"الكتالوج", navStory:"دليل الشراء", navShare:'طلب تجريبي', heroEyebrow:'متجر GameStore', heroTitle:"جهّز مساحة اللعب الخاصة بك.", heroCopy:"اكتشف أجهزة الألعاب والألعاب والملحقات المناسبة لمساحتك.", heroCta:'العب تكسير الطوب', heroLink:"تصفّح المنتجات", heroArt:"يد تحكم ثلاثية الأبعاد تدور فوق قاعدة مضيئة", cardsEyebrow:'المتجر', cardsTitle:"كتالوج متجر الألعاب", cardsCopy:"اختر فئة لاستعراض المنتجات. الأسعار تجريبية.", storyEyebrow:"دليل الشراء", storyTitle:"اختر المنصة المناسبة.", storyCopy:"تحقق من المنصة أسفل كل منتج قبل إضافته إلى السلّة. يُفعّل رمز Steam على Steam بينما يتطلب شريط Nintendo 64 جهازاً متوافقاً.", shareTitle:'جرّب إنشاء طلب.', shareCopy:'راجع المنتجات والكميات في سلّتك. الطلب تجريبي ولا يشمل دفعاً أو شحناً أو إرسال أكواد.', shareButton:'تصفّح الكتالوج', footer:'GameStore · متجر ألعاب الفيديو', cart:'السلّة', add:'أضف إلى السلّة', empty:'سلّتك فارغة.', remove:'إزالة', total:'المجموع', confirm:'تأكيد الطلب التجريبي', done:'تم تأكيد الطلب التجريبي', close:'إغلاق', quantity:'الكمية', demo:'طلب تجريبي', saved:'تمت الإضافة إلى السلّة', all:"كل المنتجات"
 }
};
