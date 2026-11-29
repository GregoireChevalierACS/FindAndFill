import type { CelluleDeFormulaire, Classeur, ModeleDeFormulaire } from '@findandfill/domain';
import { describe, expect, it, vi } from 'vitest';
import type {
  FichierEntrant,
  GabaritDeFormulaire,
  LecteurSources,
  OuvreurDeFormulaire,
} from './ports.js';
import { preparerFormulaire } from './preparer-formulaire.js';

const MODELE: ModeleDeFormulaire = {
  nom: 'Bon de commande',
  sources: [{ id: 'lignes', libelle: 'Lignes', empreinte: { entetes: ['Devis', 'Référence'] } }],
  parametres: ['devis'],
  champs: [
    {
      id: 'devis',
      nature: 'parametre',
      parametre: 'devis',
      cible: { onglet: 'Bon', adresse: 'B2' },
    },
  ],
  tableaux: [
    {
      id: 'articles',
      source: 'lignes',
      filtres: [{ colonne: 'Devis', operateur: 'egal', parametre: 'devis' }],
      cible: { onglet: 'Bon', premiereLigne: 5, derniereLigne: 9 },
      colonnes: [{ colonne: 'Référence', type: 'texte', vers: 'A' }],
    },
  ],
};

const fichier = (nom: string): FichierEntrant => ({ nom, octets: new Uint8Array([1]) });
const SOURCE: Classeur = {
  feuilles: [
    {
      nom: '',
      lignes: [
        ['Devis', 'Référence'],
        ['D-1', 'CH-24'],
        ['D-2', 'VE-08'],
      ],
    },
  ],
};

function gabarit() {
  const ecrireDesValeurs = vi.fn<(cellules: readonly CelluleDeFormulaire[]) => Promise<Uint8Array>>(
    () => Promise.resolve(new Uint8Array([42])),
  );
  const ouvert: GabaritDeFormulaire = {
    onglets: () => ['Bon'],
    colonne: () => new Map(),
    contenu: () => 'vide',
    ecrireDesValeurs,
  };
  return { ouvert, ecrireDesValeurs };
}

const ports = (
  lire: LecteurSources['lire'],
  ouvrir: OuvreurDeFormulaire['ouvrir'],
): { lecteur: LecteurSources; ouvreur: OuvreurDeFormulaire } => ({
  lecteur: { lire },
  ouvreur: { ouvrir },
});

const demande = {
  modele: MODELE,
  sources: new Map([['lignes', fichier('devis-signes.xlsx')]]),
  parametres: new Map([['devis', 'D-1']]),
  gabarit: fichier('bon.xlsx'),
};

describe('preparerFormulaire', () => {
  it('calcule le formulaire sans écrire, puis l’écrit à la confirmation', async () => {
    const { ouvert, ecrireDesValeurs } = gabarit();
    const lire = vi.fn(() => Promise.resolve(SOURCE));
    const preparation = await preparerFormulaire(
      demande,
      ports(lire, () => Promise.resolve(ouvert)),
    );
    if (!preparation.ok) throw new Error(JSON.stringify(preparation.erreurs));
    expect(lire).toHaveBeenCalledWith(demande.sources.get('lignes'));
    expect(preparation.cellules.map(({ adresse, valeur }) => [adresse, valeur])).toEqual([
      ['B2', { nature: 'texte', texte: 'D-1' }],
      ['A5', { nature: 'texte', texte: 'CH-24' }],
    ]);
    expect(ecrireDesValeurs).not.toHaveBeenCalled();
    expect(await preparation.confirmer()).toEqual(new Uint8Array([42]));
    expect(ecrireDesValeurs).toHaveBeenCalledWith(preparation.cellules);
  });

  it('transforme une source ou un gabarit illisibles en erreurs', async () => {
    const preparation = await preparerFormulaire(
      demande,
      ports(
        () => Promise.reject(new Error('archive corrompue')),
        // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- cas d'un adapter mal élevé
        () => Promise.reject('pas un classeur'),
      ),
    );
    expect(preparation).toEqual({
      ok: false,
      erreurs: [
        { nature: 'fichier-illisible', fichier: 'devis-signes.xlsx', detail: 'archive corrompue' },
        { nature: 'fichier-illisible', fichier: 'bon.xlsx', detail: 'pas un classeur' },
      ],
    });
  });

  it('renvoie les erreurs du formulaire, sans rien écrire', async () => {
    const { ouvert, ecrireDesValeurs } = gabarit();
    const preparation = await preparerFormulaire(
      { ...demande, parametres: new Map([['devis', 'D-9']]) },
      ports(
        () => Promise.resolve(SOURCE),
        () => Promise.resolve(ouvert),
      ),
    );
    expect(preparation).toEqual({
      ok: false,
      erreurs: [{ nature: 'aucune-ligne', element: 'articles' }],
    });
    expect(ecrireDesValeurs).not.toHaveBeenCalled();
  });
});
