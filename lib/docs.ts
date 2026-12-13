export const tripDocs = [
  { label: 'Marchandises à déclarer', href: '/api/pdf/voyage/{id}?doc=declaration', hint: 'Récapitulatif pour la déclaration préalable (plafond 1,8 M DA)' },
  { label: 'Liste de courses', href: '/api/pdf/voyage/{id}?doc=liste', hint: 'Articles à acheter ou récupérer, à cocher' },
  { label: 'Manifeste du voyage', href: '/api/pdf/voyage/{id}?doc=manifeste', hint: 'Tous les colis, poids et statuts' },
  { label: 'Étiquettes des colis', href: '/api/pdf/voyage/{id}?doc=etiquettes', hint: 'Une étiquette avec QR code par commande' },
  { label: 'Feuille de remise', href: '/api/pdf/voyage/{id}?doc=remises', hint: 'Montants à encaisser et signatures' },
  { label: 'Relevé de gains du voyage', href: '/api/pdf/voyage/{id}?doc=gains', hint: 'Vos gains et la part CabaHub' },
];
