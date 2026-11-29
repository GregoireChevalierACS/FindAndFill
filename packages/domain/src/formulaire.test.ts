import { describe, expect, it } from 'vitest';
import type { Classeur, ValeurCellule } from './classeur.js';
import {
  lireValeur,
  remplirFormulaire,
  type ChampDeFormulaire,
  type ModeleDeFormulaire,
  type TableauDeFormulaire,
} from './formulaire.js';
import type { SourceDuModele } from './modele-remplissage.js';
import { centimes } from './montant.js';
import type { VueCible } from './remplissage.js';

type CelluleFactice = string | { formule: string };

/** Cible factice : onglet → adresse → texte ou formule. */
function vue(onglets: Record<string, Record<string, CelluleFactice>>): VueCible {
  return {
    onglets: () => Object.keys(onglets),
    colonne: () => new Map(),
    contenu(onglet, adresse) {
      const contenu = onglets[onglet]?.[adresse];
      if (contenu === undefined) return 'vide';
      return typeof contenu === 'string' ? 'valeur' : 'formule';
    },
  };
}

const ENTETES_LIGNES = ['N° devis', 'Référence', 'Désignation', 'Quantité', 'Fournisseur'];
const ENTETES_DEVIS = ['N° devis', 'Client', 'Date de signature'];

const LIGNES: SourceDuModele = {
  id: 'lignes',
  libelle: 'Lignes des devis signés',
  empreinte: { onglet: 'Lignes', entetes: ENTETES_LIGNES },
};
const DEVIS: SourceDuModele = {
  id: 'devis',
  libelle: 'Devis signés',
  empreinte: { onglet: 'Devis signés', entetes: ENTETES_DEVIS },
};

/** L'export du logiciel de devis : un onglet par source. */
function lExport(
  lignes: ValeurCellule[][] = [
    ['D-1', 'CH-24', 'Chaudière gaz 24 kW', 1, 'Distri'],
    [],
    ['D-1', 'VE-08', "Vase d'expansion 8 L", '2', 'Hydro'],
    ['D-1', 'MO-01', "Main d'œuvre", 6, ''],
    ['D-2', 'CH-24', 'Chaudière gaz 24 kW', 1, 'Distri'],
    ['D-1', 'RO-15', 'Robinet 15/21', 4, 'Distri'],
  ],
  devis: ValeurCellule[][] = [
    ['D-1', 'Mme Claire Girard', '2027-02-07'],
    ['D-2', 'M. Pierre Fournier', '2027-02-10'],
  ],
): Map<string, Classeur> {
  return new Map([
    ['lignes', { feuilles: [{ nom: 'Lignes', lignes: [ENTETES_LIGNES, ...lignes] }] }],
    ['devis', { feuilles: [{ nom: 'Devis signés', lignes: [ENTETES_DEVIS, ...devis] }] }],
  ]);
}

const PAR_DEVIS = { colonne: 'N° devis', operateur: 'egal', parametre: 'devis' } as const;

const CHAMPS: readonly ChampDeFormulaire[] = [
  {
    id: 'numero',
    nature: 'parametre',
    parametre: 'commande',
    cible: { onglet: 'Bon', adresse: 'B2' },
  },
  {
    id: 'client',
    nature: 'colonne',
    source: 'devis',
    filtres: [PAR_DEVIS],
    colonne: 'Client',
    type: 'texte',
    cible: { onglet: 'Bon', adresse: 'B3' },
  },
  {
    id: 'signature',
    nature: 'colonne',
    source: 'devis',
    filtres: [PAR_DEVIS],
    colonne: 'Date de signature',
    type: 'date',
    cible: { onglet: 'Bon', adresse: 'B4' },
  },
];

const ARTICLES: TableauDeFormulaire = {
  id: 'articles',
  source: 'lignes',
  filtres: [PAR_DEVIS, { colonne: 'Fournisseur', operateur: 'egal', parametre: 'fournisseur' }],
  cible: { onglet: 'Bon', premiereLigne: 8, derniereLigne: 10 },
  colonnes: [
    { colonne: 'Référence', type: 'texte', vers: 'A' },
    { colonne: 'Désignation', type: 'texte', vers: 'B' },
    { colonne: 'Quantité', type: 'nombre', vers: 'D' },
  ],
};

const BON: ModeleDeFormulaire = {
  nom: 'Bon de commande',
  sources: [LIGNES, DEVIS],
  parametres: ['commande', 'devis', 'fournisseur'],
  champs: CHAMPS,
  tableaux: [ARTICLES],
};

const PARAMETRES = new Map([
  ['commande', 'BC-2027-0001'],
  ['devis', 'D-1'],
  ['fournisseur', 'Distri'],
]);

const CIBLE = vue({ Bon: { A1: 'BON DE COMMANDE', A7: 'Réf.', D12: { formule: 'SUM(D8:D10)' } } });

const remplir = (
  modele: ModeleDeFormulaire = BON,
  sources = lExport(),
  parametres: ReadonlyMap<string, string> = PARAMETRES,
  cible = CIBLE,
) => remplirFormulaire(modele, sources, parametres, cible);

const erreursDe = (resultat: ReturnType<typeof remplir>) => (resultat.ok ? [] : resultat.erreurs);

describe('remplirFormulaire', () => {
  it('écrit les paramètres, la ligne retenue et les lignes du tableau, avec leur provenance', () => {
    expect(remplir()).toEqual({
      ok: true,
      cellules: [
        {
          onglet: 'Bon',
          adresse: 'B2',
          valeur: { nature: 'texte', texte: 'BC-2027-0001' },
          provenance: { element: 'numero', source: null, lignes: [] },
        },
        {
          onglet: 'Bon',
          adresse: 'B3',
          valeur: { nature: 'texte', texte: 'Mme Claire Girard' },
          provenance: { element: 'client', source: 'devis', lignes: [2] },
        },
        {
          onglet: 'Bon',
          adresse: 'B4',
          valeur: { nature: 'date', date: '2027-02-07' },
          provenance: { element: 'signature', source: 'devis', lignes: [2] },
        },
        ...[
          ['A8', { nature: 'texte', texte: 'CH-24' }, 2],
          ['B8', { nature: 'texte', texte: 'Chaudière gaz 24 kW' }, 2],
          ['D8', { nature: 'nombre', nombre: 1 }, 2],
          ['A9', { nature: 'texte', texte: 'RO-15' }, 7],
          ['B9', { nature: 'texte', texte: 'Robinet 15/21' }, 7],
          ['D9', { nature: 'nombre', nombre: 4 }, 7],
        ].map(([adresse, valeur, ligne]) => ({
          onglet: 'Bon',
          adresse,
          valeur,
          provenance: { element: 'articles', source: 'lignes', lignes: [ligne] },
        })),
      ],
    });
  });

  it('recopie les lignes dans l’ordre de la source, jusqu’à la dernière ligne du gabarit', () => {
    const resultat = remplir(BON, lExport(), new Map([...PARAMETRES, ['fournisseur', 'Hydro']]));
    expect(resultat.ok && resultat.cellules.filter(({ adresse }) => adresse.endsWith('8'))).toEqual(
      [
        expect.objectContaining({ adresse: 'A8', valeur: { nature: 'texte', texte: 'VE-08' } }),
        expect.objectContaining({ adresse: 'B8' }),
        // « 2 » écrit en texte par le logiciel : lu comme un nombre.
        expect.objectContaining({ adresse: 'D8', valeur: { nature: 'nombre', nombre: 2 } }),
      ],
    );
    const pleine = {
      ...BON,
      tableaux: [{ ...ARTICLES, cible: { ...ARTICLES.cible, derniereLigne: 9 } }],
    };
    expect(remplir(pleine).ok).toBe(true);
  });

  it('filtre aussi par une valeur fixe, ou par différence', () => {
    const sansMainDOeuvre: TableauDeFormulaire = {
      ...ARTICLES,
      filtres: [
        { colonne: 'N° devis', operateur: 'egal', valeur: 'D-1' },
        { colonne: 'Fournisseur', operateur: 'different', valeur: '' },
      ],
      cible: { ...ARTICLES.cible, derniereLigne: 20 },
    };
    const resultat = remplir({ ...BON, champs: [], tableaux: [sansMainDOeuvre] });
    const references = resultat.ok
      ? resultat.cellules.filter(({ adresse }) => adresse.startsWith('A')).map((c) => c.valeur)
      : [];
    expect(references).toEqual(
      ['CH-24', 'VE-08', 'RO-15'].map((texte) => ({ nature: 'texte', texte })),
    );
  });

  it('recopie, sans filtre, toutes les lignes non vides sous les en-têtes', () => {
    const tout: TableauDeFormulaire = {
      ...ARTICLES,
      filtres: [],
      cible: { ...ARTICLES.cible, derniereLigne: 20 },
      colonnes: [{ colonne: 'Référence', type: 'texte', vers: 'A' }],
    };
    const avecDesBlancs = lExport([
      ['D-1', 'CH-24', 'Chaudière gaz 24 kW', 1, 'Distri'],
      // Des cellules présentes mais vides : une ligne vide, comme une ligne sans cellule.
      ['', null, '  ', '', ''],
      [],
      ['D-1', 'MO-01', "Main d'œuvre", 6, ''],
    ]);
    const resultat = remplir({ ...BON, champs: [], tableaux: [tout] }, avecDesBlancs);
    expect(resultat.ok && resultat.cellules.map(({ valeur }) => valeur)).toEqual(
      ['CH-24', 'MO-01'].map((texte) => ({ nature: 'texte', texte })),
    );
  });

  it('refuse un tableau plus long que la place du gabarit, sans rien écrire', () => {
    const petit = { ...ARTICLES, cible: { ...ARTICLES.cible, derniereLigne: 8 } };
    expect(remplir({ ...BON, tableaux: [petit] })).toEqual({
      ok: false,
      erreurs: [{ nature: 'trop-de-lignes', element: 'articles', lignes: 2, capacite: 1 }],
    });
  });

  it('refuse un tableau ou un champ sans aucune ligne retenue', () => {
    const resultat = remplir(BON, lExport(), new Map([...PARAMETRES, ['devis', 'D-9']]));
    expect(erreursDe(resultat)).toEqual([
      { nature: 'aucune-ligne', element: 'client' },
      { nature: 'aucune-ligne', element: 'signature' },
      { nature: 'aucune-ligne', element: 'articles' },
    ]);
  });

  it('refuse un champ dont plusieurs lignes sont retenues', () => {
    const doublee = lExport(undefined, [
      ['D-1', 'Mme Claire Girard', '2027-02-07'],
      ['D-1', 'Mme Claire Girard', '2027-02-08'],
    ]);
    expect(erreursDe(remplir({ ...BON, tableaux: [] }, doublee))).toEqual([
      { nature: 'plusieurs-lignes', element: 'client', lignes: [2, 3] },
      { nature: 'plusieurs-lignes', element: 'signature', lignes: [2, 3] },
    ]);
  });

  it('refuse une valeur illisible, en nommant la ligne, la colonne et le type', () => {
    const illisible = lExport(
      [['D-1', 'CH-24', 'Chaudière', 'beaucoup', 'Distri']],
      [['D-1', 'Mme Claire Girard', 'février']],
    );
    expect(erreursDe(remplir(BON, illisible))).toEqual([
      {
        nature: 'valeur-illisible',
        element: 'signature',
        ligne: 2,
        colonne: 'Date de signature',
        type: 'date',
        valeur: 'février',
      },
      {
        nature: 'valeur-illisible',
        element: 'articles',
        ligne: 2,
        colonne: 'Quantité',
        type: 'nombre',
        valeur: 'beaucoup',
      },
    ]);
  });

  it('signale un paramètre manquant, pour un champ comme pour un filtre', () => {
    const resultat = remplir(BON, lExport(), new Map([['devis', 'D-1']]));
    expect(erreursDe(resultat)).toEqual([
      { nature: 'parametre-manquant', element: 'numero', parametre: 'commande' },
      { nature: 'parametre-manquant', element: 'articles', parametre: 'fournisseur' },
    ]);
  });

  it('signale le paramètre manquant d’un filtre de champ', () => {
    const resultat = remplir({ ...BON, tableaux: [] }, lExport(), new Map([['commande', 'BC']]));
    expect(erreursDe(resultat)).toEqual([
      { nature: 'parametre-manquant', element: 'client', parametre: 'devis' },
      { nature: 'parametre-manquant', element: 'signature', parametre: 'devis' },
    ]);
  });

  it('lit comme vides les dernières cellules d’une ligne plus courte que les en-têtes', () => {
    const courte = lExport([['D-1', 'CH-24', 'Chaudière', 1]]);
    const toutes: TableauDeFormulaire = {
      ...ARTICLES,
      filtres: [PAR_DEVIS, { colonne: 'Fournisseur', operateur: 'egal', valeur: '' }],
      colonnes: [{ colonne: 'Fournisseur', type: 'texte', vers: 'E' }],
    };
    expect(remplir({ ...BON, champs: [], tableaux: [toutes] }, courte)).toMatchObject({
      ok: true,
      cellules: [{ adresse: 'E8', valeur: { nature: 'texte', texte: '' } }],
    });
  });

  it('signale une source absente ou dont la structure a changé, une seule fois', () => {
    const sansLignes = new Map([...lExport()].filter(([id]) => id !== 'lignes'));
    expect(erreursDe(remplir(BON, sansLignes))).toEqual([
      { nature: 'source-absente', source: 'lignes' },
    ]);
    const modifiee = new Map([
      ...lExport(),
      ['devis', { feuilles: [{ nom: 'Devis signés', lignes: [['N° devis', 'Client']] }] }],
    ]);
    expect(erreursDe(remplir(BON, modifiee))).toEqual([
      {
        nature: 'structure-modifiee',
        source: 'devis',
        changements: [{ nature: 'colonnes-supprimees', colonnes: ['Date de signature'] }],
      },
    ]);
  });

  it('signale une source non déclarée et une colonne inconnue', () => {
    const fautif: ModeleDeFormulaire = {
      ...BON,
      champs: [{ ...CHAMPS[1], source: 'contrats' } as ChampDeFormulaire],
      tableaux: [
        {
          ...ARTICLES,
          colonnes: [{ colonne: 'Prix', type: 'montant', vers: 'E' }],
          filtres: [{ colonne: 'Chantier', operateur: 'egal', valeur: 'x' }],
        },
      ],
    };
    expect(erreursDe(remplir(fautif))).toEqual([
      { nature: 'source-inconnue', element: 'client', source: 'contrats' },
      { nature: 'colonne-inconnue', element: 'articles', colonne: 'Prix' },
      { nature: 'colonne-inconnue', element: 'articles', colonne: 'Chantier' },
    ]);
  });

  it('signale un onglet absent du gabarit', () => {
    const ailleurs: ModeleDeFormulaire = {
      ...BON,
      champs: [{ ...CHAMPS[0], cible: { onglet: 'Commande', adresse: 'B2' } } as ChampDeFormulaire],
      tableaux: [{ ...ARTICLES, cible: { ...ARTICLES.cible, onglet: 'Commande' } }],
    };
    // Rien n'est lu pour un onglet absent : le paramètre manquant n'est pas signalé en plus.
    expect(erreursDe(remplir(ailleurs, lExport(), new Map([['devis', 'D-1']])))).toEqual([
      { nature: 'onglet-cible-introuvable', element: 'numero', onglet: 'Commande' },
      { nature: 'onglet-cible-introuvable', element: 'articles', onglet: 'Commande' },
    ]);
  });

  it('refuse d’écrire sur une formule, et deux fois dans la même cellule', () => {
    const surLaFormule: ModeleDeFormulaire = {
      ...BON,
      champs: [
        { ...CHAMPS[0], cible: { onglet: 'Bon', adresse: 'D12' } } as ChampDeFormulaire,
        { ...CHAMPS[1], cible: { onglet: 'Bon', adresse: 'A8' } } as ChampDeFormulaire,
        { ...CHAMPS[2], cible: { onglet: 'Bon', adresse: 'A8' } } as ChampDeFormulaire,
      ],
    };
    expect(erreursDe(remplir(surLaFormule))).toEqual([
      { nature: 'cible-en-double', element: 'signature', onglet: 'Bon', adresse: 'A8' },
      { nature: 'cible-formule', element: 'numero', onglet: 'Bon', adresse: 'D12' },
    ]);
  });
});

describe('lireValeur', () => {
  it.each<[ValeurCellule, ReturnType<typeof lireValeur>]>([
    [3, { nature: 'nombre', nombre: 3 }],
    [2.5, { nature: 'nombre', nombre: 2.5 }],
    [' 4 ', { nature: 'nombre', nombre: 4 }],
    ['2,5', { nature: 'nombre', nombre: 2.5 }],
    ['-1.25', { nature: 'nombre', nombre: -1.25 }],
    ['1 200', { nature: 'nombre', nombre: 1200 }],
    ['', null],
    [null, null],
    ['2,5,1', null],
    ['x3', null],
    ['3x', null],
    [Number.POSITIVE_INFINITY, null],
    [Number.NaN, null],
  ])('lit %j comme un nombre : %j', (valeur, attendu) => {
    expect(lireValeur(valeur, 'nombre')).toEqual(attendu);
  });

  it('lit un texte sans ses espaces superflus, et une cellule vide comme un texte vide', () => {
    expect(lireValeur('  Chaudière   gaz ', 'texte')).toEqual({
      nature: 'texte',
      texte: 'Chaudière gaz',
    });
    expect(lireValeur(null, 'texte')).toEqual({ nature: 'texte', texte: '' });
  });

  it('lit un montant en centimes, et refuse ce qui n’en est pas un', () => {
    expect(lireValeur('1 234,50', 'montant')).toEqual({
      nature: 'montant',
      montant: centimes(123450),
    });
    expect(lireValeur('environ', 'montant')).toBeNull();
  });

  it('lit une date, et refuse ce qui n’en est pas une', () => {
    expect(lireValeur('07/02/2027', 'date')).toEqual({ nature: 'date', date: '2027-02-07' });
    expect(lireValeur('2027-02-30', 'date')).toBeNull();
  });
});
