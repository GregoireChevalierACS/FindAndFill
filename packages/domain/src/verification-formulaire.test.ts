import { describe, expect, it } from 'vitest';
import type { ChampDeFormulaire, ModeleDeFormulaire, TableauDeFormulaire } from './formulaire.js';
import type { SourceDuModele } from './modele-remplissage.js';
import { verifierModeleDeFormulaire } from './verification-formulaire.js';

const ARTICLES: TableauDeFormulaire = {
  id: 'articles',
  source: 'lignes',
  filtres: [{ colonne: 'N° devis', operateur: 'egal', parametre: 'devis' }],
  cible: { onglet: 'Bon', premiereLigne: 8, derniereLigne: 20 },
  colonnes: [
    { colonne: 'Référence', type: 'texte', vers: 'A' },
    { colonne: 'Quantité', type: 'nombre', vers: 'D' },
  ],
};

const LIGNES: SourceDuModele = {
  id: 'lignes',
  libelle: 'Lignes',
  empreinte: { onglet: 'Lignes', entetes: ['N° devis', 'Référence', 'Quantité'] },
};

const NUMERO: ChampDeFormulaire = {
  id: 'numero',
  nature: 'parametre',
  parametre: 'commande',
  cible: { onglet: 'Bon', adresse: 'B2' },
};

const BON: ModeleDeFormulaire = {
  nom: 'Bon de commande',
  sources: [LIGNES],
  parametres: ['commande', 'devis'],
  champs: [
    NUMERO,
    {
      id: 'premiere-reference',
      nature: 'colonne',
      source: 'lignes',
      filtres: [{ colonne: 'Référence', operateur: 'egal', valeur: 'CH-24' }],
      colonne: 'Quantité',
      type: 'nombre',
      cible: { onglet: 'Bon', adresse: 'B3' },
    },
  ],
  tableaux: [ARTICLES],
};

describe('verifierModeleDeFormulaire', () => {
  it('ne trouve rien à redire à un modèle correct', () => {
    expect(verifierModeleDeFormulaire(BON)).toEqual([]);
  });

  it('accepte un formulaire de seuls paramètres, sans source', () => {
    expect(
      verifierModeleDeFormulaire({ ...BON, sources: [], champs: [NUMERO], tableaux: [] }),
    ).toEqual([]);
  });

  it('accepte un formulaire fait d’un seul tableau', () => {
    expect(verifierModeleDeFormulaire({ ...BON, champs: [] })).toEqual([]);
  });

  it('refuse un formulaire sans champ ni tableau', () => {
    expect(verifierModeleDeFormulaire({ ...BON, champs: [], tableaux: [] })).toEqual([
      { nature: 'formulaire-vide' },
    ]);
  });

  it('signale les identifiants en double, une fois chacun', () => {
    expect(
      verifierModeleDeFormulaire({
        ...BON,
        sources: [LIGNES, LIGNES],
        parametres: ['commande', 'devis', 'devis', 'devis'],
        tableaux: [ARTICLES, { ...ARTICLES, id: 'numero' }],
      }),
    ).toEqual([
      { nature: 'identifiant-en-double', quoi: 'source', id: 'lignes' },
      { nature: 'identifiant-en-double', quoi: 'element', id: 'numero' },
      { nature: 'identifiant-en-double', quoi: 'parametre', id: 'devis' },
    ]);
  });

  it('signale des en-têtes vides ou en double', () => {
    expect(
      verifierModeleDeFormulaire({
        ...BON,
        sources: [
          { id: 'vide', libelle: '', empreinte: { entetes: ['', ''] } },
          { id: 'double', libelle: '', empreinte: { entetes: ['A', '', 'A', 'B', ''] } },
        ],
        champs: [NUMERO],
        tableaux: [],
      }),
    ).toEqual([
      { nature: 'entetes-vides', source: 'vide' },
      { nature: 'entete-en-double', source: 'double', entete: 'A' },
    ]);
  });

  it('signale une source, une colonne ou un paramètre inconnus', () => {
    expect(
      verifierModeleDeFormulaire({
        ...BON,
        parametres: ['commande'],
        champs: [
          {
            id: 'client',
            nature: 'colonne',
            source: 'devis',
            filtres: [],
            colonne: 'Client',
            type: 'texte',
            cible: { onglet: 'Bon', adresse: 'B4' },
          },
          {
            id: 'quantite',
            nature: 'colonne',
            source: 'lignes',
            filtres: [{ colonne: 'Chantier', operateur: 'egal', parametre: 'chantier' }],
            colonne: 'Prix',
            type: 'montant',
            cible: { onglet: 'Bon', adresse: 'B5' },
          },
          {
            id: 'fournisseur',
            nature: 'parametre',
            parametre: 'fournisseur',
            cible: { onglet: 'Bon', adresse: 'B6' },
          },
        ],
        tableaux: [{ ...ARTICLES, colonnes: [{ colonne: 'Prix', type: 'montant', vers: 'E' }] }],
      }),
    ).toEqual([
      { nature: 'source-inconnue', element: 'client', source: 'devis' },
      { nature: 'colonne-inconnue', element: 'quantite', colonne: 'Prix' },
      { nature: 'colonne-inconnue', element: 'quantite', colonne: 'Chantier' },
      { nature: 'parametre-inconnu', element: 'quantite', parametre: 'chantier' },
      { nature: 'parametre-inconnu', element: 'fournisseur', parametre: 'fournisseur' },
      { nature: 'colonne-inconnue', element: 'articles', colonne: 'Prix' },
      { nature: 'parametre-inconnu', element: 'articles', parametre: 'devis' },
    ]);
  });

  it('signale un tableau sans colonne', () => {
    expect(
      verifierModeleDeFormulaire({ ...BON, tableaux: [{ ...ARTICLES, colonnes: [] }] }),
    ).toEqual([{ nature: 'tableau-sans-colonne', element: 'articles' }]);
  });

  it.each<[string, Partial<TableauDeFormulaire['cible']>, string, string]>([
    ['une première ligne nulle', { premiereLigne: 0 }, 'premiereLigne', '0'],
    ['une première ligne décimale', { premiereLigne: 8.5 }, 'premiereLigne', '8.5'],
    ['une dernière ligne avant la première', { derniereLigne: 7 }, 'derniereLigne', '7'],
    ['une dernière ligne décimale', { derniereLigne: 20.5 }, 'derniereLigne', '20.5'],
  ])('refuse %s', (_cas, cible, champ, valeur) => {
    const tableau = { ...ARTICLES, cible: { ...ARTICLES.cible, ...cible } };
    expect(verifierModeleDeFormulaire({ ...BON, tableaux: [tableau] })).toContainEqual({
      nature: 'cible-invalide',
      element: 'articles',
      champ,
      valeur,
    });
  });

  it('accepte un tableau d’une seule ligne, dès la première', () => {
    const tableau = {
      ...ARTICLES,
      cible: { ...ARTICLES.cible, premiereLigne: 1, derniereLigne: 1 },
    };
    expect(verifierModeleDeFormulaire({ ...BON, tableaux: [tableau] })).toEqual([]);
  });

  it('refuse une adresse ou une colonne cible invalide', () => {
    expect(
      verifierModeleDeFormulaire({
        ...BON,
        champs: [{ ...NUMERO, cible: { onglet: 'Bon', adresse: 'B0' } }],
        tableaux: [
          {
            ...ARTICLES,
            colonnes: [
              { colonne: 'Référence', type: 'texte', vers: 'a' },
              { colonne: 'Quantité', type: 'nombre', vers: 'XFE' },
            ],
          },
        ],
      }),
    ).toEqual([
      { nature: 'cible-invalide', element: 'numero', champ: 'adresse', valeur: 'B0' },
      { nature: 'cible-invalide', element: 'articles', champ: 'vers', valeur: 'a' },
      { nature: 'cible-invalide', element: 'articles', champ: 'vers', valeur: 'XFE' },
    ]);
  });
});
