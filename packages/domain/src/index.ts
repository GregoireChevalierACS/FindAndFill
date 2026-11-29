export { additionner, centimes, lireMontant, montantDeCellule, type Centimes } from './montant.js';
export { controlerEquilibre, type ControleEquilibre, type LigneEcriture } from './ecriture.js';
export { texteCellule, type Classeur, type Feuille, type ValeurCellule } from './classeur.js';
export {
  ecrireAdresse,
  lettresColonne,
  lireAdresse,
  numeroColonne,
  type Adresse,
} from './colonnes.js';
export { anneeDe, lireDate, moisDe, type DateIso } from './dates.js';
export {
  empreinteDeLigne,
  LIGNES_EXPLOREES,
  proposerLigneEntetes,
  repererTableau,
  type ChangementStructure,
  type EmpreinteSource,
  type ResultatReperage,
  type TableauRepere,
} from './structure.js';
export type {
  Filtre,
  Mesure,
  ModeleRemplissage,
  Regle,
  RegleMensuelle,
  RegleMensuelleParCle,
  RegleParCle,
  RegleTotal,
  SourceDuModele,
} from './modele-remplissage.js';
export {
  calculerRemplissage,
  type Avertissement,
  type CelluleARemplir,
  type ErreurRemplissage,
  type Provenance,
  type ResultatRemplissage,
  type VueCible,
} from './remplissage.js';
export { verifierModele, type ProblemeModele } from './verification.js';
export {
  lirePdfParZones,
  verifierModeleDeLecturePdf,
  type AncrePdf,
  type ChampLu,
  type ChampPdf,
  type ChangementDeMiseEnPage,
  type ErreurDeChamp,
  type FragmentDeTexte,
  type ModeleDeLecturePdf,
  type Point,
  type ProblemeModelePdf,
  type Rectangle,
  type ResultatLecturePdf,
  type TexteDuPdf,
  type TypeDeChampPdf,
  type ZonePdf,
} from './lecture-pdf.js';
export {
  lireValeur,
  remplirFormulaire,
  type CelluleDeFormulaire,
  type ChampDeFormulaire,
  type CibleDeCellule,
  type ErreurDeFormulaire,
  type FiltreDeFormulaire,
  type ModeleDeFormulaire,
  type ProvenanceDeFormulaire,
  type ResultatFormulaire,
  type TableauDeFormulaire,
  type TypeDeValeur,
  type ValeurEcrite,
} from './formulaire.js';
export {
  verifierModeleDeFormulaire,
  type ProblemeDeFormulaire,
} from './verification-formulaire.js';
