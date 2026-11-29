/**
 * Recette des formulaires : un bon de commande rempli par la vraie chaîne (cas d'usage, lecteur
 * de sources, gabarit .xlsx), à partir d'un export Excel, puis relu par un outil indépendant
 * (ExcelJS), comme Excel le lirait.
 */
import { preparerFormulaire, type FichierEntrant } from '@findandfill/application';
import type { ModeleDeFormulaire } from '@findandfill/domain';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { lecteurSources, ouvreurGabaritXlsx } from './index.js';

const PORTS = { lecteur: lecteurSources, ouvreur: ouvreurGabaritXlsx };

async function enXlsx(remplir: (classeur: ExcelJS.Workbook) => void): Promise<FichierEntrant> {
  const classeur = new ExcelJS.Workbook();
  remplir(classeur);
  return { nom: 'classeur.xlsx', octets: new Uint8Array(await classeur.xlsx.writeBuffer()) };
}

/** L'export du logiciel de devis : les devis signés, et leurs lignes. */
const lExport = () =>
  enXlsx((classeur) => {
    const devis = classeur.addWorksheet('Devis signés');
    devis.addRow(['N° devis', 'Client', 'Date de signature']);
    devis.addRow(['D-2027-0001', 'Claire Girard', new Date(Date.UTC(2027, 1, 7))]);
    const lignes = classeur.addWorksheet('Lignes');
    lignes.addRow(['N° devis', 'Référence', 'Désignation', 'Quantité', 'Fournisseur']);
    lignes.addRow([
      'D-2027-0001',
      'CH-24',
      'Chaudière gaz à condensation 24 kW',
      1,
      "Distri'Therm",
    ]);
    lignes.addRow(['D-2027-0001', 'VE-08', "Vase d'expansion 8 L", 2, 'Hydro Pièces']);
    lignes.addRow(['D-2027-0001', 'RO-15', 'Robinet 15/21 & raccords', 4, "Distri'Therm"]);
  });

/** Le bon de commande d'un fournisseur : en-tête, tableau des articles, et un total en formule. */
const leGabarit = async () => {
  const fichier = await enXlsx((classeur) => {
    const bon = classeur.addWorksheet('Bon');
    bon.getCell('A1').value = 'BON DE COMMANDE';
    bon.getCell('A2').value = 'N°';
    bon.getCell('A3').value = 'Chantier';
    bon.getCell('A4').value = 'Signé le';
    bon.getCell('B4').numFmt = 'dd/mm/yyyy';
    bon.getRow(6).values = ['Référence', 'Désignation', 'Quantité'];
    bon.getCell('C12').value = { formula: 'SUM(C7:C11)' };
  });
  return { ...fichier, nom: 'bon-de-commande.xlsx' };
};

const PAR_DEVIS = { colonne: 'N° devis', operateur: 'egal', parametre: 'devis' } as const;

const BON: ModeleDeFormulaire = {
  nom: 'Bon de commande',
  sources: [
    {
      id: 'devis',
      libelle: 'Devis signés',
      empreinte: { onglet: 'Devis signés', entetes: ['N° devis', 'Client', 'Date de signature'] },
    },
    {
      id: 'lignes',
      libelle: 'Lignes',
      empreinte: {
        onglet: 'Lignes',
        entetes: ['N° devis', 'Référence', 'Désignation', 'Quantité', 'Fournisseur'],
      },
    },
  ],
  parametres: ['commande', 'devis', 'fournisseur'],
  champs: [
    {
      id: 'numero',
      nature: 'parametre',
      parametre: 'commande',
      cible: { onglet: 'Bon', adresse: 'B2' },
    },
    {
      id: 'chantier',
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
  ],
  tableaux: [
    {
      id: 'articles',
      source: 'lignes',
      filtres: [PAR_DEVIS, { colonne: 'Fournisseur', operateur: 'egal', parametre: 'fournisseur' }],
      cible: { onglet: 'Bon', premiereLigne: 7, derniereLigne: 11 },
      colonnes: [
        { colonne: 'Référence', type: 'texte', vers: 'A' },
        { colonne: 'Désignation', type: 'texte', vers: 'B' },
        { colonne: 'Quantité', type: 'nombre', vers: 'C' },
      ],
    },
  ],
};

describe('recette des formulaires : un bon de commande', () => {
  it('remplit le gabarit à partir de l’export, sans toucher au reste du classeur', async () => {
    const preparation = await preparerFormulaire(
      {
        modele: BON,
        sources: new Map([
          ['devis', { ...(await lExport()), nom: 'devis-signes.xlsx' }],
          ['lignes', { ...(await lExport()), nom: 'devis-signes.xlsx' }],
        ]),
        parametres: new Map([
          ['commande', 'BC-2027-0001'],
          ['devis', 'D-2027-0001'],
          ['fournisseur', "Distri'Therm"],
        ]),
        gabarit: await leGabarit(),
      },
      PORTS,
    );
    if (!preparation.ok) throw new Error(JSON.stringify(preparation.erreurs));

    const relu = new ExcelJS.Workbook();
    // Même conversion que la recette du remplissage : les types d’ExcelJS ignorent Uint8Array.
    await relu.xlsx.load((await preparation.confirmer()) as unknown as ArrayBuffer);
    const bon = relu.getWorksheet('Bon');
    const valeur = (adresse: string) => bon?.getCell(adresse).value;
    expect(valeur('A1')).toBe('BON DE COMMANDE');
    expect(valeur('B2')).toBe('BC-2027-0001');
    expect(valeur('B3')).toBe('Claire Girard');
    expect(valeur('B4')).toEqual(new Date(Date.UTC(2027, 1, 7)));
    expect(bon?.getCell('B4').numFmt).toBe('dd/mm/yyyy');
    expect([7, 8, 9].map((ligne) => ['A', 'B', 'C'].map((c) => valeur(`${c}${ligne}`)))).toEqual([
      ['CH-24', 'Chaudière gaz à condensation 24 kW', 1],
      ['RO-15', 'Robinet 15/21 & raccords', 4],
      [null, null, null],
    ]);
    expect(valeur('C12')).toMatchObject({ formula: 'SUM(C7:C11)' });
  });
});
