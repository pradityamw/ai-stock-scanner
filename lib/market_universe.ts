export interface StockRegistryItem {
  ticker: string;
  name: string;
  sector: string;
}

// ---------------------------------------------------------------------------
// IDX Stock Universe — LQ45 + IDX80 liquid stocks
// Sorted by liquidity/trading volume (most active first)
// Last updated: 2026-06
// ---------------------------------------------------------------------------
export const IDX_STOCK_UNIVERSE: StockRegistryItem[] = [
  // ── Banking (most liquid IDX sector) ─────────────────────────────────────
  { ticker: "BBCA.JK", name: "Bank Central Asia", sector: "Banking" },
  { ticker: "BBRI.JK", name: "Bank Rakyat Indonesia", sector: "Banking" },
  { ticker: "BMRI.JK", name: "Bank Mandiri", sector: "Banking" },
  { ticker: "BBNI.JK", name: "Bank Negara Indonesia", sector: "Banking" },
  { ticker: "BRIS.JK", name: "Bank Syariah Indonesia", sector: "Banking" },
  { ticker: "BBTN.JK", name: "Bank Tabungan Negara", sector: "Banking" },
  { ticker: "BDMN.JK", name: "Bank Danamon Indonesia", sector: "Banking" },
  { ticker: "BNGA.JK", name: "Bank CIMB Niaga", sector: "Banking" },
  { ticker: "NISP.JK", name: "Bank OCBC NISP", sector: "Banking" },
  { ticker: "PNBN.JK", name: "Bank Pan Indonesia", sector: "Banking" },
  { ticker: "BTPS.JK", name: "Bank BTPN Syariah", sector: "Banking" },
  { ticker: "BNLI.JK", name: "Bank Permata", sector: "Banking" },

  // ── Technology ────────────────────────────────────────────────────────────
  { ticker: "GOTO.JK", name: "GoTo Gojek Tokopedia", sector: "Technology" },
  { ticker: "BUKA.JK", name: "Bukalapak.com", sector: "Technology" },
  { ticker: "EMTK.JK", name: "Elang Mahkota Teknologi", sector: "Technology" },
  { ticker: "DMMX.JK", name: "Digital Mediatama Maxima", sector: "Technology" },
  { ticker: "MCAS.JK", name: "M Cash Integrasi", sector: "Technology" },
  { ticker: "DCII.JK", name: "DCI Indonesia", sector: "Technology" },
  { ticker: "WIFI.JK", name: "Solusi Sinergi Digital", sector: "Technology" },
  { ticker: "AXIO.JK", name: "Axiata Group", sector: "Technology" },

  // ── Consumer Goods ────────────────────────────────────────────────────────
  { ticker: "UNVR.JK", name: "Unilever Indonesia", sector: "Consumer Goods" },
  { ticker: "ICBP.JK", name: "Indofood CBP Sukses Makmur", sector: "Consumer Goods" },
  { ticker: "MYOR.JK", name: "Mayora Indah", sector: "Consumer Goods" },
  { ticker: "INDF.JK", name: "Indofood Sukses Makmur", sector: "Consumer Goods" },
  { ticker: "ULTJ.JK", name: "Ultra Jaya Milk Industry", sector: "Consumer Goods" },
  { ticker: "SIDO.JK", name: "Industri Jamu dan Farmasi Sido Muncul", sector: "Consumer Goods" },
  { ticker: "CLEO.JK", name: "Sariguna Primatirta", sector: "Consumer Goods" },
  { ticker: "DLTA.JK", name: "Delta Djakarta", sector: "Consumer Goods" },
  { ticker: "ROTI.JK", name: "Nippon Indosari Corpindo", sector: "Consumer Goods" },
  { ticker: "HERO.JK", name: "Hero Supermarket", sector: "Consumer Goods" },
  { ticker: "CAMP.JK", name: "Campina Ice Cream Industry", sector: "Consumer Goods" },

  // ── Energy & Oil & Gas ────────────────────────────────────────────────────
  { ticker: "PGAS.JK", name: "Perusahaan Gas Negara", sector: "Energy" },
  { ticker: "AKRA.JK", name: "AKR Corporindo", sector: "Energy" },
  { ticker: "MEDC.JK", name: "Medco Energi Internasional", sector: "Energy" },
  { ticker: "ENRG.JK", name: "Energi Mega Persada", sector: "Energy" },
  { ticker: "INCO.JK", name: "Vale Indonesia", sector: "Energy" },
  { ticker: "ELSA.JK", name: "Elnusa", sector: "Energy" },
  { ticker: "ESSA.JK", name: "Surya Esa Perkasa", sector: "Energy" },
  { ticker: "Raja.JK", name: "Rukun Raharja", sector: "Energy" },

  // ── Mining & Commodities ──────────────────────────────────────────────────
  { ticker: "ANTM.JK", name: "Aneka Tambang", sector: "Mining" },
  { ticker: "PTBA.JK", name: "Bukit Asam", sector: "Mining" },
  { ticker: "ADRO.JK", name: "Adaro Energy Indonesia", sector: "Mining" },
  { ticker: "ITMG.JK", name: "Indo Tambangraya Megah", sector: "Mining" },
  { ticker: "HRUM.JK", name: "Harum Energy", sector: "Mining" },
  { ticker: "BSSR.JK", name: "Baramulti Suksessarana", sector: "Mining" },
  { ticker: "DOID.JK", name: "Delta Dunia Makmur", sector: "Mining" },
  { ticker: "MDKA.JK", name: "Merdeka Copper Gold", sector: "Mining" },
  { ticker: "TINS.JK", name: "Timah", sector: "Mining" },
  { ticker: "MBMA.JK", name: "Merdeka Battery Materials", sector: "Mining" },
  { ticker: "NCKL.JK", name: "Trimegah Bangun Persada", sector: "Mining" },
  { ticker: "AMMN.JK", name: "Amman Mineral Internasional", sector: "Mining" },

  // ── Telecommunications ────────────────────────────────────────────────────
  { ticker: "TLKM.JK", name: "Telkom Indonesia", sector: "Telecommunications" },
  { ticker: "EXCL.JK", name: "XL Axiata", sector: "Telecommunications" },
  { ticker: "ISAT.JK", name: "Indosat", sector: "Telecommunications" },
  { ticker: "FREN.JK", name: "Smartfren Telecom", sector: "Telecommunications" },
  { ticker: "TOWR.JK", name: "Sarana Menara Nusantara", sector: "Telecommunications" },
  { ticker: "MTEL.JK", name: "Dayamitra Telekomunikasi", sector: "Telecommunications" },

  // ── Automotive & Heavy Equipment ──────────────────────────────────────────
  { ticker: "ASII.JK", name: "Astra International", sector: "Automotive" },
  { ticker: "SMSM.JK", name: "Selamat Sempurna", sector: "Automotive" },
  { ticker: "AUTO.JK", name: "Astra Otoparts", sector: "Automotive" },
  { ticker: "UNTR.JK", name: "United Tractors", sector: "Automotive" },
  { ticker: "HEXA.JK", name: "Hexindo Adiperkasa", sector: "Automotive" },

  // ── Property & Real Estate ────────────────────────────────────────────────
  { ticker: "BSDE.JK", name: "Bumi Serpong Damai", sector: "Property" },
  { ticker: "CTRA.JK", name: "Ciputra Development", sector: "Property" },
  { ticker: "SMRA.JK", name: "Summarecon Agung", sector: "Property" },
  { ticker: "PWON.JK", name: "Pakuwon Jati", sector: "Property" },
  { ticker: "LPKR.JK", name: "Lippo Karawaci", sector: "Property" },
  { ticker: "DILD.JK", name: "Intiland Development", sector: "Property" },
  { ticker: "APLN.JK", name: "Agung Podomoro Land", sector: "Property" },

  // ── Healthcare & Pharma ───────────────────────────────────────────────────
  { ticker: "KLBF.JK", name: "Kalbe Farma", sector: "Healthcare" },
  { ticker: "KAEF.JK", name: "Kimia Farma", sector: "Healthcare" },
  { ticker: "MIKA.JK", name: "Mitra Keluarga Karyasehat", sector: "Healthcare" },
  { ticker: "SILO.JK", name: "Siloam International Hospitals", sector: "Healthcare" },
  { ticker: "HEAL.JK", name: "Medikaloka Hermina", sector: "Healthcare" },
  { ticker: "MEDS.JK", name: "Medikaloka Hermina", sector: "Healthcare" },
  { ticker: "PRDA.JK", name: "Prodia Widyahusada", sector: "Healthcare" },

  // ── Plantation & Agribusiness ─────────────────────────────────────────────
  { ticker: "AALI.JK", name: "Astra Agro Lestari", sector: "Plantation" },
  { ticker: "LSIP.JK", name: "PP London Sumatra Indonesia", sector: "Plantation" },
  { ticker: "SSMS.JK", name: "Sawit Sumbermas Sarana", sector: "Plantation" },
  { ticker: "DSNG.JK", name: "Dharma Satya Nusantara", sector: "Plantation" },
  { ticker: "TAPG.JK", name: "Triputra Agro Persada", sector: "Plantation" },

  // ── Infrastructure & Construction ─────────────────────────────────────────
  { ticker: "JSMR.JK", name: "Jasa Marga", sector: "Infrastructure" },
  { ticker: "WIKA.JK", name: "Wijaya Karya", sector: "Infrastructure" },
  { ticker: "PTPP.JK", name: "PP (Pembangunan Perumahan)", sector: "Infrastructure" },
  { ticker: "ADHI.JK", name: "Adhi Karya", sector: "Infrastructure" },
  { ticker: "WSKT.JK", name: "Waskita Karya", sector: "Infrastructure" },
  { ticker: "ACST.JK", name: "Acset Indonusa", sector: "Infrastructure" },

  // ── Retail ────────────────────────────────────────────────────────────────
  { ticker: "MAPI.JK", name: "Mitra Adiperkasa", sector: "Retail" },
  { ticker: "ACES.JK", name: "Ace Hardware Indonesia", sector: "Retail" },
  { ticker: "AMRT.JK", name: "Sumber Alfaria Trijaya", sector: "Retail" },
  { ticker: "MIDI.JK", name: "Midi Utama Indonesia", sector: "Retail" },
  { ticker: "RANC.JK", name: "Supra Boga Lestari", sector: "Retail" },

  // ── Basic Materials & Chemicals ───────────────────────────────────────────
  { ticker: "SMGR.JK", name: "Semen Indonesia", sector: "Basic Materials" },
  { ticker: "INTP.JK", name: "Indocement Tunggal Prakarsa", sector: "Basic Materials" },
  { ticker: "TPIA.JK", name: "Chandra Asri Pacific", sector: "Basic Materials" },
  { ticker: "BRPT.JK", name: "Barito Pacific", sector: "Basic Materials" },
  { ticker: "INKP.JK", name: "Indah Kiat Pulp & Paper", sector: "Basic Materials" },
  { ticker: "TKIM.JK", name: "Pabrik Kertas Tjiwi Kimia", sector: "Basic Materials" },
  { ticker: "ARNA.JK", name: "Arwana Citramulia", sector: "Basic Materials" },

  // ── Finance (Non-bank) ────────────────────────────────────────────────────
  { ticker: "ADMF.JK", name: "Adira Dinamika Multi Finance", sector: "Finance" },
  { ticker: "BFIN.JK", name: "BFI Finance Indonesia", sector: "Finance" },
  { ticker: "MFIN.JK", name: "Mandala Multifinance", sector: "Finance" },
  { ticker: "WOMF.JK", name: "Wahana Ottomitra Multiartha", sector: "Finance" },

  // ── Media & Entertainment ─────────────────────────────────────────────────
  { ticker: "SCMA.JK", name: "Surya Citra Media", sector: "Media" },
  { ticker: "MNCN.JK", name: "Media Nusantara Citra", sector: "Media" },
  { ticker: "LINK.JK", name: "Link Net", sector: "Media" },

  // ── Logistics & Transportation ────────────────────────────────────────────
  { ticker: "SMDR.JK", name: "Samudera Indonesia", sector: "Transportation" },
  { ticker: "BIRD.JK", name: "Blue Bird", sector: "Transportation" },
  { ticker: "ASSA.JK", name: "Adi Sarana Armada", sector: "Transportation" },
];
