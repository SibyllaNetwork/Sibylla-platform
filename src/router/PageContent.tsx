import React from 'react';
import { buildCrumbs } from '../navigation/menuHelpers';
import MENU from '../navigation/menu';
import HomePage                   from '../modules/home/HomePage/HomePage';
import ModificaProfilo             from '../modules/profilo/ModificaProfilo/ModificaProfilo';
import PortafoglioAziendale        from '../modules/profilo/PortafoglioAziendale/PortafoglioAziendale';
import PortafoglioPersonale        from '../modules/profilo/PortafoglioPersonale/PortafoglioPersonale';
import Scadenzario                 from '../modules/profilo/Scadenzario/Scadenzario';
import RuoliFunzioni               from '../modules/profilo/RuoliFunzioni/RuoliFunzioni';
import ResetProfili                from '../modules/profilo/ResetProfili/ResetProfili';
import Organigramma                from '../modules/profilo/Organigramma/Organigramma';
import IMieiBusinessPage           from '../modules/executive/IMieiBusinessPage/IMieiBusinessPage';
import IMieiRistorantiPage         from '../modules/executive/IMieiRistorantiPage/IMieiRistorantiPage';
import LeMieDestinazioni           from '../modules/executive/LeMieDestinazioni/LeMieDestinazioni';
import AcquistoServizi             from '../modules/operation/AcquistoServizi/AcquistoServizi';
import GiornaleImpresa             from '../modules/executive/GiornaleImpresa/GiornaleImpresa';
import SSPI                        from '../modules/executive/SSPI/SSPI';
import AnalisiDistribuzione        from '../modules/executive/AnalisiDistribuzione/AnalisiDistribuzione';
import ComparazioneMercato         from '../modules/executive/ComparazioneMercato/ComparazioneMercato';
import CreaStrategia               from '../modules/executive/strategie/CreaStrategia/CreaStrategia';
import ModificaStrategia           from '../modules/executive/strategie/ModificaStrategia/ModificaStrategia';
import CalendarioStrategie         from '../modules/executive/strategie/CalendarioStrategie/CalendarioStrategie';
import CalendarioMaster            from '../modules/executive/strategie/CalendarioMaster/CalendarioMaster';
import SuggerimentiDataDriven      from '../modules/sales/pricing/SuggerimentiDataDriven/SuggerimentiDataDriven';
import ScreeningOpenPrice          from '../modules/sales/pricing/ScreeningOpenPrice/ScreeningOpenPrice';
import PricingBenchmark            from '../modules/sales/pricing/PricingBenchmark/PricingBenchmark';
import PickupAnalysis              from '../modules/sales/pricing/PickupAnalysis/PickupAnalysis';
import OccupancyAnalysis           from '../modules/sales/pricing/OccupancyAnalysis/OccupancyAnalysis';
import AdrAnalysis                 from '../modules/sales/pricing/AdrAnalysis/AdrAnalysis';
import ValueAnalysis              from '../modules/sales/pricing/ValueAnalysis/ValueAnalysis';
import ExecutiveOverview          from '../modules/executive/ExecutiveOverview/ExecutiveOverview';
import FinanceOverview            from '../modules/finance/FinanceOverview/FinanceOverview';
import BreakEvenPoint             from '../modules/finance/BreakEvenPoint/BreakEvenPoint';
import Cashflow                   from '../modules/finance/Cashflow/Cashflow';
import WifAnalysis                from '../modules/finance/WifAnalysis/WifAnalysis';
import ScenariMensili             from '../modules/finance/ScenariMensili/ScenariMensili';
import ProfitTrend                from '../modules/finance/ProfitTrend/ProfitTrend';
import CostAnalysis               from '../modules/finance/CostAnalysis/CostAnalysis';
import IncomingAnalysis           from '../modules/finance/IncomingAnalysis/IncomingAnalysis';
import LedgerAnalysis             from '../modules/finance/LedgerAnalysis/LedgerAnalysis';
import DecisionTree               from '../modules/finance/DecisionTree/DecisionTree';
import ReportPickup               from '../modules/sales/pricing/ReportPickup/ReportPickup';
import ReportCityTax              from '../modules/finance/ReportCityTax/ReportCityTax';
import TariffeDisponibilita        from '../modules/sales/distribution/TariffeDisponibilita/TariffeDisponibilita';
import GestionePianiTariffari      from '../modules/sales/distribution/GestionePianiTariffari/GestionePianiTariffari';
import MaggiorazioniPromozioni     from '../modules/sales/distribution/MaggiorazioniPromozioni/MaggiorazioniPromozioni';
import PrenotazioniIDS             from '../modules/sales/distribution/PrenotazioniIDS/PrenotazioniIDS';
import PrenotazioniIDSDettaglio    from '../modules/sales/distribution/PrenotazioniIDS/PrenotazioniIDSDettaglio';
import CalendarioTariffe           from '../modules/sales/distribution/CalendarioTariffe/CalendarioTariffe';
import CalendarioAnnuale           from '../modules/sales/distribution/CalendarioAnnuale/CalendarioAnnuale';
import ForesightRevenue            from '../modules/sales/distribution/ForesightRevenue/ForesightRevenue';
import MonthlyTrend                from '../modules/sales/distribution/MonthlyTrend/MonthlyTrend';
import ForecastAnalysis            from '../modules/sales/distribution/ForecastAnalysis/ForecastAnalysis';
import AllocazioneRisorse          from '../modules/sales/booking/AllocazioneRisorse/AllocazioneRisorse';
import VoipServiceHub              from '../modules/sales/booking/VoipServiceHub/VoipServiceHub';
import ImpostaDistribuzione        from '../modules/sales/ricavi/ImpostaDistribuzione/ImpostaDistribuzione';
import ComponiAnnunci              from '../modules/sales/ricavi/ComponiAnnunci/ComponiAnnunci';
import BudgetAnalysis              from '../modules/sales/ricavi/BudgetAnalysis/BudgetAnalysis';
import SegmentAnalysis             from '../modules/sales/ricavi/SegmentAnalysis/SegmentAnalysis';
import MieiContratti               from '../modules/sales/ricavi/MieiContratti/MieiContratti';
import InserisciContrattoVendita   from '../modules/sales/ricavi/InserisciContrattoVendita/InserisciContrattoVendita';
import VisualizzaContratto         from '../modules/sales/ricavi/VisualizzaContratto/VisualizzaContratto';
import CreaAziendaVendita          from '../modules/sales/ricavi/CreaAziendaVendita/CreaAziendaVendita';
import BudgetRicavi                from '../modules/sales/ricavi/BudgetRicavi/BudgetRicavi';
import SalesOverview               from '../modules/sales/SalesOverview/SalesOverview';
import PurchasingOverview         from '../modules/purchasing/PurchasingOverview/PurchasingOverview';
import FatturazionePassiva         from '../modules/purchasing/FatturazionePassiva/FatturazionePassiva';
import OnTheBookAnalysis           from '../modules/operation/OnTheBookAnalysis/OnTheBookAnalysis';
import OperationOverview           from '../modules/operation/OperationOverview/OperationOverview';
import GuestRoomAnalysis           from '../modules/operation/GuestRoomAnalysis/GuestRoomAnalysis';
import OspitiInCasa                from '../modules/operation/OspitiInCasa/OspitiInCasa';
import AnalisiOccupazione          from '../modules/operation/AnalisiOccupazione/AnalisiOccupazione';
import ContiCamera                 from '../modules/operation/ContiCamera/ContiCamera';
import EmissioneDocumenti          from '../modules/operation/EmissioneDocumenti/EmissioneDocumenti';
import FatturaDocumento            from '../modules/operation/FatturaDocumento/FatturaDocumento';
import GestioneDocumenti           from '../modules/operation/GestioneDocumenti/GestioneDocumenti';
import ContiAperti                 from '../modules/operation/ContiAperti/ContiAperti';
import MovimentiSoggiorno           from '../modules/operation/MovimentiSoggiorno/MovimentiSoggiorno';
import ContiChiusi                 from '../modules/operation/ContiChiusi/ContiChiusi';
import MovimentiAttesa             from '../modules/operation/MovimentiAttesa/MovimentiAttesa';
import ContiPassanti               from '../modules/operation/ContiPassanti/ContiPassanti';
import ScadenzeIncassi             from '../modules/operation/ScadenzeIncassi/ScadenzeIncassi';
import NuovoContoPassante          from '../modules/operation/NuovoContoPassante/NuovoContoPassante';
import Segnalazioni                from '../modules/operation/Segnalazioni/Segnalazioni';
import AssegnazioniIncarichi       from '../modules/operation/AssegnazioniIncarichi/AssegnazioniIncarichi';
import MaintenanceAnalysis         from '../modules/operation/MaintenanceAnalysis/MaintenanceAnalysis';
import BiOp                        from '../modules/appop/BiOp/BiOp';
import OrdineServizio              from '../modules/operation/OrdineServizio/OrdineServizio';
import RichiesteOperative          from '../modules/operation/RichiesteOperative/RichiesteOperative';
import CreaPratica                 from '../modules/operation/CreaPratica/CreaPratica';
import MonitoraggioPratiche        from '../modules/operation/MonitoraggioPratiche/MonitoraggioPratiche';
import MarketLens                  from '../modules/sales/pricing/MarketLens/MarketLens';
import ActionCentre                from '../modules/sales/pricing/ActionCentre/ActionCentre';
import LiveDisplay                 from '../modules/executive/LiveDisplay/LiveDisplay';
import AreaMerceologica            from '../modules/purchasing/AreaMerceologica/AreaMerceologica';
import DettaglioAreaMerceologica   from '../modules/purchasing/AreaMerceologica/DettaglioAreaMerceologica';
import ClasseProdotti              from '../modules/purchasing/AreaMerceologica/ClasseProdotti';
import ProdottoDettaglio           from '../modules/purchasing/AreaMerceologica/ProdottoDettaglio';
import CatalogoCart                from '../modules/purchasing/AreaMerceologica/CatalogoCart';
import CatalogoCheckout            from '../modules/purchasing/AreaMerceologica/CatalogoCheckout';
import CatalogoPagamento           from '../modules/purchasing/AreaMerceologica/CatalogoPagamento';
import Servizi                     from '../modules/purchasing/Servizi/Servizi';
import CreaProdotto                from '../modules/purchasing/CreaProdotto/CreaProdotto';
import ListaProdotti               from '../modules/purchasing/ListaProdotti/ListaProdotti';
import GestioneAnnunci             from '../modules/purchasing/GestioneAnnunci/GestioneAnnunci';
import Matchzone                   from '../modules/purchasing/Matchzone/Matchzone';
import TableauPage                 from '../modules/sales/booking/TableauPage/TableauPage';
import NuovaPrenotazione           from '../modules/sales/booking/NuovaPrenotazione/NuovaPrenotazione';
import AnalisiBooking              from '../modules/sales/booking/AnalisiBooking/AnalisiBooking';
import GrigliaDisponibilita        from '../modules/sales/booking/GrigliaDisponibilita/GrigliaDisponibilita';
import GrigliaDisponibilitaEstesa  from '../modules/sales/booking/GrigliaDisponibilitaEstesa/GrigliaDisponibilitaEstesa';
import EfficienzaOperativa         from '../modules/sales/booking/EfficienzaOperativa/EfficienzaOperativa';
import Assegnazione                from '../modules/sales/booking/Assegnazione/Assegnazione';
import CentroNotifiche             from '../modules/notifiche/CentroNotifiche/CentroNotifiche';
import ConfiguraNotifiche          from '../modules/notifiche/ConfiguraNotifiche/ConfiguraNotifiche';
import Chat                        from '../modules/chat/Chat/Chat';
import AssistenzaHome              from '../admin/SibyllaAdminPanel/AssistenzaHome/AssistenzaHome';
import AssistAdmin                 from '../admin/SibyllaAdminPanel/AssistenzaHome/AssistAdmin';
import PlatformAdminStub           from '../admin/SibyllaAdminPanel/AssistenzaHome/PlatformAdminStub';
import CreaAzienda                 from '../admin/SibyllaAdminPanel/AssistenzaHome/CreaAzienda';
import CreaMappingAziende          from '../admin/SibyllaAdminPanel/AssistenzaHome/CreaMappingAziende';
import PaGestioneAziende           from '../admin/SibyllaAdminPanel/AssistenzaHome/GestioneAziende';
import CreaDeposito                from '../admin/SibyllaAdminPanel/AssistenzaHome/CreaDeposito';
import Commissioni                 from '../admin/SibyllaAdminPanel/AssistenzaHome/Commissioni';
import GestioneBonifici            from '../admin/SibyllaAdminPanel/AssistenzaHome/GestioneBonifici';
import WalletSibylla               from '../admin/SibyllaAdminPanel/AssistenzaHome/WalletSibylla';
import VccEmesse                   from '../admin/SibyllaAdminPanel/AssistenzaHome/VccEmesse';
import ServiziDatiCerved           from '../admin/SibyllaAdminPanel/AssistenzaHome/ServiziDatiCerved';
import GestioneCommissioni         from '../admin/SibyllaAdminPanel/AssistenzaHome/GestioneCommissioni';
import CommissioneDinamica         from '../admin/SibyllaAdminPanel/AssistenzaHome/CommissioneDinamica';
import Soggiorno                   from '../admin/SibyllaAdminPanel/AssistenzaHome/Soggiorno';
import CodiceSconti                from '../admin/SibyllaAdminPanel/AssistenzaHome/CodiceSconti';
import ProcessiAutomatici          from '../admin/SibyllaAdminPanel/AssistenzaHome/ProcessiAutomatici';
import CacheManager                from '../admin/SibyllaAdminPanel/AssistenzaHome/CacheManager';
import GestionePagine              from '../admin/SibyllaAdminPanel/AssistenzaHome/GestionePagine';
import SibyllaAdminPanel           from '../admin/SibyllaAdminPanel/SibyllaAdminPanel';
import { isPlatformAdminPage, PLATFORM_ADMIN_PLATFORM_PAGE } from '../navigation/platformAdminMenu';
import Planner                     from '../modules/operation/planner';
import PlanimetriaEditor            from '../modules/operation/planner/PlanimetriaEditor/PlanimetriaEditor';
import SaleTavoli                   from '../modules/operation/SaleTavoli/SaleTavoli';
// ── Food & Beverage: pagine native della sezione ──
import SalaRistoranteFb            from '../modules/operation/FoodBeverage/SalaRistorante/SalaRistorante';
import GestioneComandaFb          from '../modules/operation/FoodBeverage/GestioneComanda/GestioneComanda';
import LibroPrenotazioniFb        from '../modules/operation/FoodBeverage/LibroPrenotazioni/LibroPrenotazioni';
import FbIngredienti              from '../modules/operation/FoodBeverage/Economato/FbIngredienti';
import MagGiacenze                from '../modules/operation/FoodBeverage/Magazzino/Giacenze/MagGiacenze';
import MagArticoli                from '../modules/operation/FoodBeverage/Magazzino/Articoli/MagArticoli';
import MagRicevi                  from '../modules/operation/FoodBeverage/Magazzino/RiceviMerce/MagRicevi';
import MagMovimenti               from '../modules/operation/FoodBeverage/Magazzino/Movimenti/MagMovimenti';
import MagRiordino                from '../modules/operation/FoodBeverage/Magazzino/Riordino/MagRiordino';
import MagOrdini                  from '../modules/operation/FoodBeverage/Magazzino/Ordini/MagOrdini';
import MagRicette                 from '../modules/operation/FoodBeverage/Magazzino/Ricette/MagRicette';
import MagInventario              from '../modules/operation/FoodBeverage/Magazzino/Inventario/MagInventario';
import MagImpostazioni            from '../modules/operation/FoodBeverage/Magazzino/Impostazioni/MagImpostazioni';
import FbFoodCost                 from '../modules/operation/FoodBeverage/Economato/FbFoodCost';
import FbKds                      from '../modules/operation/FoodBeverage/Kds/FbKds';
import FbCassa                    from '../modules/operation/FoodBeverage/Cassa/FbCassa';
import OspitiGiornoFb             from '../modules/operation/FoodBeverage/OspitiGiorno/OspitiGiorno';
import DashboardFb                from '../modules/operation/FoodBeverage/DashboardFb/DashboardFb';
import FbOutlet                   from '../modules/operation/FoodBeverage/Outlet/FbOutlet';
import FbTurni                    from '../modules/operation/FoodBeverage/Turni/FbTurni';
import FbTipiMenu                 from '../modules/operation/FoodBeverage/Menu/FbTipiMenu';
import FbCategorie                from '../modules/operation/FoodBeverage/Menu/FbCategorie';
import FbVociMenu                 from '../modules/operation/FoodBeverage/Menu/FbVociMenu';
import FbMenuGiorno               from '../modules/operation/FoodBeverage/Menu/FbMenuGiorno';
import FbWebMenu                  from '../modules/operation/FoodBeverage/Menu/FbWebMenu';
import FbAllergeni                from '../modules/operation/FoodBeverage/Generali/FbAllergeni';
import FbCategorieCliente         from '../modules/operation/FoodBeverage/Generali/FbCategorieCliente';
import FbStampanti                from '../modules/operation/FoodBeverage/Generali/FbStampanti';
import FbServiceMonitor           from '../modules/operation/FoodBeverage/Generali/FbServiceMonitor';
import FbConfigEmail              from '../modules/operation/FoodBeverage/Generali/FbConfigEmail';
import FbMobileWallet             from '../modules/operation/FoodBeverage/Generali/FbMobileWallet';
import FbUtenti                   from '../modules/operation/FoodBeverage/Amministrazione/FbUtenti';
import FbRuoli                    from '../modules/operation/FoodBeverage/Amministrazione/FbRuoli';
import FbWalletClienti            from '../modules/operation/FoodBeverage/Amministrazione/FbWalletClienti';
// ── Pagine portate da platform (Razor) → sibylla-platform ──
import Anagrafiche                 from '../modules/operation/Anagrafiche/Anagrafiche';
import ArriviPartenze              from '../modules/operation/ArriviPartenze/ArriviPartenze';
import SchedineAlloggiati          from '../modules/operation/SchedineAlloggiati/SchedineAlloggiati';
import RilevamentoPresenze         from '../modules/operation/RilevamentoPresenze/RilevamentoPresenze';
import RegistroPresenze            from '../modules/operation/RegistroPresenze/RegistroPresenze';
import Cassa                       from '../modules/operation/Cassa/Cassa';
import IMieiServizi                from '../modules/sales/servizi/IMieiServizi/IMieiServizi';
import CreaServizio                from '../modules/sales/servizi/CreaServizio/CreaServizio';
import IMieiPreventivi             from '../modules/sales/preventivi/IMieiPreventivi/IMieiPreventivi';
import CreaPreventivo              from '../modules/sales/preventivi/CreaPreventivo/CreaPreventivo';
import EditorTemplateSoggiorno     from '../modules/sales/preventivi/CreaPreventivo/EditorTemplateSoggiorno';
import ConfiguraServizio           from '../modules/sales/preventivi/ConfiguraServizio/ConfiguraServizio';
import ImpostaCentroDiCosto        from '../modules/finance/ImpostaCentroDiCosto/ImpostaCentroDiCosto';
import ArchivioPersonale           from '../modules/hr/ArchivioPersonale/ArchivioPersonale';
import CreaAnagrafica              from '../modules/hr/CreaAnagrafica/CreaAnagrafica';
import CollaboratoreEsterno        from '../modules/hr/CollaboratoreEsterno/CollaboratoreEsterno';
import AssegnaObiettivo            from '../modules/hr/AssegnaObiettivo/AssegnaObiettivo';
import MonitoraggioPerformance     from '../modules/hr/MonitoraggioPerformance/MonitoraggioPerformance';
import HrOverview                  from '../modules/hr/HrOverview/HrOverview';
import ProfileAnalysis             from '../modules/hr/ProfileAnalysis/ProfileAnalysis';
import NoteSpese                   from '../modules/hr/NoteSpese/NoteSpese';
import NotaSpeseMensile            from '../modules/hr/NoteSpese/NotaSpeseMensile';
import Cedolini                    from '../modules/hr/Cedolini/Cedolini';
import RichiesteFerie              from '../modules/hr/RichiesteFerie/RichiesteFerie';
import PianoFerie                  from '../modules/hr/PianoFerie/PianoFerie';
import Timbrature                  from '../modules/hr/Timbrature/Timbrature';
import QrKiosk                     from '../modules/hr/QrKiosk/QrKiosk';
import SibyllaHr                   from '../modules/hr/SibyllaHr/SibyllaHr';
import type { SibyllaHrView }      from '../modules/hr/SibyllaHr/SibyllaHr';
import CabinaControllo             from '../modules/finance/CabinaControllo/CabinaControllo';
import ContoEconomicoSegmentato    from '../modules/finance/ContoEconomicoSegmentato/ContoEconomicoSegmentato';
import AnalisiIndici               from '../modules/finance/AnalisiIndici/AnalisiIndici';
import MarginWaterfall             from '../modules/finance/MarginWaterfall/MarginWaterfall';
import BudgetComplessivo           from '../modules/finance/BudgetComplessivo/BudgetComplessivo';
import BudgetCosti                 from '../modules/finance/BudgetCosti/BudgetCosti';
import SimulatoriScenari           from '../modules/finance/SimulatoriScenari/SimulatoriScenari';
import StatoCamere                 from '../modules/impostazioni/StatoCamere/StatoCamere';
import PrevisioneMovimenti         from '../modules/impostazioni/PrevisioneMovimenti/PrevisioneMovimenti';
import PianoCamere                 from '../modules/impostazioni/PianoCamere/PianoCamere';
import SchedaQuestura              from '../modules/impostazioni/SchedaQuestura/SchedaQuestura';
import LogDiSistema                from '../modules/impostazioni/LogDiSistema/LogDiSistema';
import InformazioniStruttura       from '../modules/impostazioni/InformazioniStruttura/InformazioniStruttura';
import Configuratore               from '../modules/impostazioni/Configuratore/Configuratore';
import { apriSezioneAppOp } from '../modules/impostazioni/Configuratore/panes/AppOp/AppOp';
import CreaStruttura               from '../modules/impostazioni/CreaStruttura/CreaStruttura';
import MonitoraggioCanali          from '../modules/impostazioni/MonitoraggioCanali/MonitoraggioCanali';
import Interfacce                  from '../modules/impostazioni/Interfacce/Interfacce';
import Inventario                  from '../modules/stanze/Inventario/Inventario';
import InventarioCamere            from '../modules/impostazioni/InventarioCamere/InventarioCamere';
import RiepilogoBacheche           from '../modules/impostazioni/RiepilogoBacheche/RiepilogoBacheche';
import Forniture                   from '../modules/purchasing/Forniture/Forniture';
import IMieiTotem                  from '../modules/hardware/IMieiTotem/IMieiTotem';
import SchedaTotem                 from '../modules/hardware/SchedaTotem/SchedaTotem';
import GestioneDiagnostica         from '../modules/hardware/GestioneDiagnostica/GestioneDiagnostica';
import RichiedeTotem               from '../modules/hardware/_shared/RichiedeTotem';
import EditorPalinsesti            from '../modules/hardware/EditorPalinsesti/EditorPalinsesti';
import PianificaTrasmissioni       from '../modules/hardware/PianificaTrasmissioni/PianificaTrasmissioni';
import SpaziPubblicitari           from '../modules/hardware/SpaziPubblicitari/SpaziPubblicitari';
import AcquistaSpazi               from '../modules/hardware/AcquistaSpazi/AcquistaSpazi';
import SysadminIndex               from '../modules/sysadmin/Index/SysadminIndex';
import GestioneAziende             from '../modules/sysadmin/GestioneAziende/GestioneAziende';
import GestioneUtenti              from '../modules/sysadmin/GestioneUtenti/GestioneUtenti';
import CreaMagazzino               from '../modules/magazzino/CreaMagazzino/CreaMagazzino';
import MovimentiBarcode            from '../modules/magazzino/MovimentiBarcode/MovimentiBarcode';
import PreliminareChiusura         from '../modules/magazzino/PreliminareChiusura/PreliminareChiusura';
import RegistroChiusure            from '../modules/magazzino/RegistroChiusure/RegistroChiusure';
import BilanciamentoScorte         from '../modules/magazzino/BilanciamentoScorte/BilanciamentoScorte';
import ArchivioContratti           from '../modules/finance/ArchivioContratti/ArchivioContratti';
import BenchmarkFinanziario        from '../modules/finance/BenchmarkFinanziario/BenchmarkFinanziario';
import ActivityBasedCost           from '../modules/finance/ActivityBasedCost/ActivityBasedCost';
import InserisciContrattoAcquisto  from '../modules/purchasing/InserisciContrattoAcquisto/InserisciContrattoAcquisto';
import MieiContrattiAcquisto       from '../modules/purchasing/MieiContrattiAcquisto/MieiContrattiAcquisto';
import TurniPersonale              from '../modules/hr/TurniPersonale/TurniPersonale';
import AgoraShell                  from '../modules/purchasing/Agora/AgoraShell';
import { renderPortedPage }        from '../modules/_scaffold/portedPages';
import GenericPage                 from '../modules/GenericPage';

const SIBYLLA_HR_PAGES: Record<string, SibyllaHrView> = {
  'hr-sibylla-home': 'home',
  'hr-sib-assenze': 'assenze',
  'hr-sib-calendario': 'calendario',
  'hr-sib-piano-ferie': 'piano-ferie',
  'hr-sib-presenze': 'presenze',
  'hr-sib-note-spese': 'note-spese',
  'hr-sib-documenti': 'documenti',
  'hr-sib-news': 'news',
  'hr-sib-chat': 'chat',
  'hr-sib-comunicazioni': 'comunicazioni',
  'hr-sib-rubrica': 'rubrica',
  'hr-sib-approvazioni': 'approvazioni',
  'hr-sib-richieste': 'richieste',
  'hr-sib-presenze-oggi': 'presenze-oggi',
  'hr-sib-report': 'report',
  'hr-sib-presenze-hr': 'presenze-hr',
  'hr-sib-saldi': 'saldi',
  'hr-sib-cedolini': 'cedolini',
  'hr-sib-documenti-aziendali': 'documenti-aziendali',
  'hr-sib-comunicazioni-hr': 'comunicazioni-hr',
  'hr-dipendenti': 'dipendenti',
  'hr-reparti': 'reparti',
  'hr-importa': 'importa',
  'hr-sib-registro': 'registro',
};

// ── Mappatura pageId Sibylla → percorso interno AgoraShell (MemoryRouter) ──
const AGORA_PAGEID_TO_PATH: Record<string, string> = {
  'agora-home':              '/',
  'agora-dashboard':         '/dashboard',
  'agora-accommodations':    '/accommodations',
  'agora-categories':        '/categories',
  'agora-suppliers':         '/suppliers',
  'agora-quotes':            '/quotes',
  'agora-quote-create':      '/quotes/create',
  'agora-academy':           '/academy',
  'agora-academy-personnel': '/academy/personnel',
  'agora-academy-courses':   '/academy/courses',
  'agora-dynamic-packages':  '/dynamic-packages',
  'agora-elearning':         '/elearning',
  'agora-announcements':     '/announcements',
  'agora-announcements-manage': '/announcements/manage',
  'agora-group-purchases':   '/group-purchases',
  'agora-cart':              '/cart',
  // Alias dei pageId Sibylla legacy che ora puntano alla pagina Agorà.
  'acquisti-rete':           '/group-purchases',
  'crea-acquisto':           '/group-purchases',
};

function getModuleColor(crumbs: any[]): string {
  const imp = crumbs?.find((c: any) => c.id === 'impresa');
  if (!imp) return '#5C9CD4';
  return crumbs[crumbs.indexOf(imp) + 1]?.color || '#5C9CD4';
}

interface Props {
  page: string;
  navigate: (p: string) => void;
}

export default function PageContent({ page, navigate }: Props) {
  if (page === 'home')                  return <HomePage navigate={navigate}/>;
  if (page === 'modifica-profilo')      return <ModificaProfilo navigate={navigate}/>;
  if (page === 'portafoglio-aziendale') return <PortafoglioAziendale navigate={navigate}/>;
  if (page === 'portafoglio-personale') return <PortafoglioPersonale navigate={navigate}/>;
  if (page === 'scadenzario')           return <Scadenzario navigate={navigate}/>;
  if (page === 'reset-profili')         return <ResetProfili navigate={navigate}/>;
  if (page === 'ruoli-funzioni')        return <RuoliFunzioni navigate={navigate}/>;
  if (page === 'organigramma')          return <Organigramma navigate={navigate}/>;
  if (page === 'i-miei-business')       return <IMieiBusinessPage navigate={navigate}/>;
  if (page === 'i-miei-ristoranti')     return <IMieiRistorantiPage navigate={navigate}/>;
  if (page === 'le-mie-destinazioni')   return <LeMieDestinazioni navigate={navigate}/>;
  if (page === 'acquisti-servizi')      return <AcquistoServizi navigate={navigate}/>;
  if (page === 'giornale-impresa')      return <GiornaleImpresa navigate={navigate}/>;
  if (page === 'sspi')                  return <SSPI navigate={navigate}/>;
  if (page === 'analisi-dist-exec')     return <AnalisiDistribuzione navigate={navigate}/>;
  if (page === 'analisi-dist-sales')    return <AnalisiDistribuzione navigate={navigate}/>;
  if (page === 'crea-strategia')        return <CreaStrategia navigate={navigate}/>;
  if (page === 'modifica-strategia')    return <ModificaStrategia navigate={navigate}/>;
  if (page === 'calendario-strategie')  return <CalendarioStrategie navigate={navigate}/>;
  if (page === 'calendario-master')     return <CalendarioMaster navigate={navigate}/>;
  if (page === 'sugg-data-driven')      return <SuggerimentiDataDriven navigate={navigate}/>;
  if (page === 'screening-open')        return <ScreeningOpenPrice navigate={navigate}/>;
  if (page === 'pricing-benchmark')     return <PricingBenchmark navigate={navigate}/>;
  if (page === 'pick-up')               return <PickupAnalysis navigate={navigate}/>;
  if (page === 'occ-analysis')          return <OccupancyAnalysis navigate={navigate}/>;
  if (page === 'adr-analysis')          return <AdrAnalysis navigate={navigate}/>;
  if (page === 'value-analysis')        return <ValueAnalysis navigate={navigate}/>;
  if (page === 'executive-overview')    return <ExecutiveOverview navigate={navigate}/>;
  if (page === 'report-pickup')         return <ReportPickup navigate={navigate}/>;
  if (page === 'report-city-tax')       return <ReportCityTax navigate={navigate}/>;
  if (page === 'finance-overview')      return <FinanceOverview navigate={navigate}/>;
  if (page === 'break-even')            return <BreakEvenPoint navigate={navigate}/>;
  if (page === 'cashflow')              return <Cashflow navigate={navigate}/>;
  if (page === 'wif-analysis')          return <WifAnalysis navigate={navigate}/>;
  if (page === 'analisi-scenari-mensili') return <ScenariMensili navigate={navigate}/>;
  if (page === 'profit-trend')          return <ProfitTrend navigate={navigate}/>;
  if (page === 'cost-analysis')         return <CostAnalysis navigate={navigate}/>;
  if (page === 'incoming-analysis')     return <IncomingAnalysis navigate={navigate}/>;
  if (page === 'ledger-analysis')       return <LedgerAnalysis navigate={navigate}/>;
  if (page === 'decision-tree')         return <DecisionTree navigate={navigate}/>;
  if (page === 'configura-notifiche')   return <ConfiguraNotifiche navigate={navigate}/>;
  if (page === 'centro-notifiche')      return <CentroNotifiche navigate={navigate}/>;
  if (page === 'chat')                  return <Chat navigate={navigate}/>;
  if (page === 'tariffe-disp')          return <TariffeDisponibilita navigate={navigate}/>;
  if (page === 'piani-tar')             return <GestionePianiTariffari navigate={navigate}/>;
  if (page === 'cal-annuale')           return <CalendarioAnnuale navigate={navigate}/>;
  if (page === 'maggiorazioni')         return <MaggiorazioniPromozioni navigate={navigate}/>;
  if (page === 'prenotazioni-ids')      return <PrenotazioniIDS navigate={navigate}/>;
  // prenotazioni-ids-dett:<iso>|<struttura> — elenco delle prenotazioni inserite
  // in una giornata (struttura facoltativa: senza, tutte le strutture).
  if (page.startsWith('prenotazioni-ids-dett')) {
    const arg = page.slice('prenotazioni-ids-dett:'.length);
    const [iso, hotel] = arg.split('|');
    return <PrenotazioniIDSDettaglio navigate={navigate} iso={iso || undefined}
      struttura={hotel ? decodeURIComponent(hotel) : undefined} key={page}/>;
  }
  if (page === 'tableau-book')          return <TableauPage navigate={navigate} key="tableau-book"/>;
  if (page === 'open-board')            return <TableauPage navigate={navigate} key="open-board" title="Open board" subtitle="Accedi in tempo reale alla disponibilità delle strutture e gestisci l'intero processo di prenotazione da un unico ambiente operativo"/>;
  if (page === 'analisi-booking')       return <AnalisiBooking navigate={navigate}/>;
  if (page === 'griglia-disp')          return <GrigliaDisponibilita navigate={navigate}/>;
  if (page === 'griglia-disp-estesa')   return <GrigliaDisponibilitaEstesa navigate={navigate}/>;
  if (page === 'efficienza-operativa')  return <EfficienzaOperativa navigate={navigate}/>;
  if (page === 'assegnazione-book')     return <Assegnazione navigate={navigate}/>;
  if (page === 'assegnazione-board')    return <Assegnazione navigate={navigate}/>;
  if (page === 'nuova-prenotazione')    return <NuovaPrenotazione navigate={navigate}/>;
  if (page === 'calendario-tariffe')    return <CalendarioTariffe navigate={navigate}/>;
  if (page === 'foresight-revenue')     return <ForesightRevenue navigate={navigate}/>;
  if (page === 'monthly-trend')         return <MonthlyTrend navigate={navigate}/>;
  if (page === 'forecast-analysis')     return <ForecastAnalysis navigate={navigate}/>;
  if (page === 'grand-total')           return <ForecastAnalysis navigate={navigate}/>;
  if (page === 'allocazione-risorse')   return <AllocazioneRisorse navigate={navigate}/>;
  if (page === 'voip')                  return <VoipServiceHub navigate={navigate}/>;
  if (page === 'imposta-dist')          return <ImpostaDistribuzione navigate={navigate}/>;
  if (page === 'comparazione-mercato')  return <ComparazioneMercato navigate={navigate}/>;
  if (page === 'componi-annunci')       return <ComponiAnnunci navigate={navigate}/>;
  if (page === 'budget-analysis')       return <BudgetAnalysis navigate={navigate}/>;
  if (page === 'segment-analysis')      return <SegmentAnalysis navigate={navigate}/>;
  if (page === 'miei-contratti-v')      return <MieiContratti navigate={navigate}/>;
  if (page === 'inserisci-contratto-v') return <InserisciContrattoVendita navigate={navigate} key="ins-contr-v"/>;
  if (page === 'modifica-contratto-v')  return <InserisciContrattoVendita navigate={navigate} editing key="mod-contr-v"/>;
  if (page === 'visualizza-contratto-v') return <VisualizzaContratto navigate={navigate}/>;
  if (page === 'crea-azienda-v')        return <CreaAziendaVendita navigate={navigate}/>;
  if (page === 'budget-ricavi')         return <BudgetRicavi navigate={navigate}/>;
  if (page === 'sales-overview')        return <SalesOverview navigate={navigate}/>;
  if (page === 'panoramica-acquisti')   return <PurchasingOverview navigate={navigate}/>;
  if (page === 'fatturazione-passiva')  return <FatturazionePassiva navigate={navigate}/>;
  if (page === 'on-the-book')           return <OnTheBookAnalysis navigate={navigate}/>;
  if (page === 'op-overview')           return <OperationOverview navigate={navigate}/>;
  if (page === 'guest-room')            return <GuestRoomAnalysis navigate={navigate}/>;
  if (page === 'planner')               return <Planner navigate={navigate}/>;
  if (page === 'sale-tavoli')           return <SaleTavoli navigate={navigate}/>;
  if (page === 'sibylla-admin')         return <AssistenzaHome navigate={navigate}/>;
  if (page === 'assist-admin')          return <AssistAdmin navigate={navigate}/>;
  if (page === PLATFORM_ADMIN_PLATFORM_PAGE) return <SibyllaAdminPanel lockedMode="platform" navigate={navigate} onBack={() => navigate('sibylla-admin')}/>;
  if (page === 'pa-crea-azienda')       return <CreaAzienda navigate={navigate}/>;
  if (page === 'pa-aziende-mapping')    return <CreaMappingAziende navigate={navigate}/>;
  if (page === 'pa-gestione-aziende')   return <PaGestioneAziende navigate={navigate}/>;
  if (page === 'pa-crea-deposito')      return <CreaDeposito navigate={navigate}/>;
  if (page === 'pa-commissioni')        return <Commissioni navigate={navigate}/>;
  if (page === 'pa-gestione-bonifici')  return <GestioneBonifici navigate={navigate}/>;
  if (page === 'pa-gestione-commissioni') return <GestioneCommissioni navigate={navigate}/>;
  if (page === 'pa-commissione-dinamica') return <CommissioneDinamica navigate={navigate}/>;
  if (page === 'pa-wallet-sibylla')     return <WalletSibylla navigate={navigate}/>;
  if (page === 'pa-vcc-emesse')         return <VccEmesse navigate={navigate}/>;
  if (page === 'pa-servizi-dati')       return <ServiziDatiCerved navigate={navigate}/>;
  if (page === 'pa-soggiorno')          return <Soggiorno navigate={navigate}/>;
  if (page === 'pa-codice-sconti')      return <CodiceSconti navigate={navigate}/>;
  if (page === 'pa-processi-automatici') return <ProcessiAutomatici navigate={navigate}/>;
  if (page === 'pa-cachemanager')       return <CacheManager navigate={navigate}/>;
  if (page === 'pa-gestione-pagine')    return <GestionePagine navigate={navigate}/>;
  if (isPlatformAdminPage(page))        return <PlatformAdminStub page={page} navigate={navigate}/>;

  // ── Pagine portate da platform ──
  if (page === 'anagrafiche-op')        return <Anagrafiche/>;
  if (page === 'arrivi-partenze')       return <ArriviPartenze navigate={navigate}/>;
  if (page === 'ospiti-in-casa')        return <OspitiInCasa navigate={navigate}/>;
  if (page === 'conti-camera')          return <ContiCamera navigate={navigate}/>;
  if (page === 'emissione-documenti')   return <EmissioneDocumenti navigate={navigate}/>;
  if (page === 'fattura-documento')     return <FatturaDocumento navigate={navigate}/>;
  if (page === 'scontrino-documento')   return <FatturaDocumento navigate={navigate}/>;
  if (page === 'ricevuta-caparra')      return <FatturaDocumento navigate={navigate}/>;
  if (page === 'gest-documenti')        return <GestioneDocumenti navigate={navigate}/>;
  if (page === 'conti-aperti')          return <ContiAperti navigate={navigate}/>;
  if (page === 'movimenti-soggiorno')   return <MovimentiSoggiorno navigate={navigate}/>;
  if (page === 'movimenti-attesa')      return <MovimentiAttesa navigate={navigate}/>;
  if (page === 'conti-chiusi')          return <ContiChiusi navigate={navigate}/>;
  if (page === 'scadenze-incassi')      return <ScadenzeIncassi navigate={navigate}/>;
  if (page === 'conti-passanti')        return <ContiPassanti navigate={navigate}/>;
  if (page === 'nuovo-conto-passante')  return <NuovoContoPassante navigate={navigate}/>;
  if (page === 'segnalazioni')          return <Segnalazioni navigate={navigate}/>;
  if (page === 'assegnazioni-incarichi') return <AssegnazioniIncarichi navigate={navigate}/>;
  if (page === 'maintenance-analysis')  return <MaintenanceAnalysis navigate={navigate}/>;
  if (page === 'bi-op')                 return <BiOp navigate={navigate}/>;
  if (page === 'ordine-servizio')       return <OrdineServizio navigate={navigate}/>;
  if (page === 'richieste-operative')   return <RichiesteOperative navigate={navigate}/>;
  if (page.startsWith('planimetria-editor:')) {
    const [struttura, pianoId] = page.slice('planimetria-editor:'.length).split('__');
    return <PlanimetriaEditor navigate={navigate} struttura={decodeURIComponent(struttura)} pianoId={Number(pianoId)} key={page}/>;
  }
  if (page === 'crea-pratica')          return <CreaPratica navigate={navigate}/>;
  if (page === 'monitoraggio-pratiche') return <MonitoraggioPratiche navigate={navigate}/>;
  if (page === 'live-display')          return <LiveDisplay navigate={navigate}/>;
  if (page === 'market-lens')           return <MarketLens navigate={navigate}/>;
  if (page.startsWith('market-lens:'))  return <MarketLens navigate={navigate} praticaId={page.slice('market-lens:'.length)} key={page}/>;
  if (page === 'action-centre')         return <ActionCentre navigate={navigate}/>;
  if (page.startsWith('action-centre:')) return <ActionCentre navigate={navigate} praticaId={page.slice('action-centre:'.length)} key={page}/>;
  if (page === 'area-merceologica')     return <AreaMerceologica navigate={navigate}/>;
  if (page.startsWith('dettaglio-area-merceologica:')) {
    const categoriaId = page.slice('dettaglio-area-merceologica:'.length);
    return <DettaglioAreaMerceologica navigate={navigate} categoriaId={categoriaId} key={page}/>;
  }
  if (page.startsWith('prodotti-classe:')) {
    const [categoriaId, classeSlug] = page.slice('prodotti-classe:'.length).split('__');
    return <ClasseProdotti navigate={navigate} categoriaId={categoriaId} classeSlug={classeSlug || ''} key={page}/>;
  }
  if (page.startsWith('prodotto:')) {
    const prodottoId = page.slice('prodotto:'.length);
    return <ProdottoDettaglio navigate={navigate} prodottoId={prodottoId} key={page}/>;
  }
  if (page === 'catalogo-cart')         return <CatalogoCart navigate={navigate}/>;
  if (page === 'catalogo-checkout')     return <CatalogoCheckout navigate={navigate}/>;
  if (page === 'catalogo-pagamento')    return <CatalogoPagamento navigate={navigate}/>;
  if (page === 'servizi-acquisto')      return <Servizi navigate={navigate}/>;
  if (page === 'crea-prodotto')         return <CreaProdotto navigate={navigate}/>;
  if (page === 'lista-prodotti')        return <ListaProdotti navigate={navigate}/>;
  if (page === 'lista-fornitori')       return <Forniture navigate={navigate}/>;
  if (page === 'gestione-annunci')      return <GestioneAnnunci navigate={navigate}/>;
  if (page === 'matchzone')             return <Matchzone navigate={navigate}/>;
  if (page === 'schedine')              return <SchedineAlloggiati navigate={navigate}/>;
  if (page === 'rilevamento-presenze')  return <RilevamentoPresenze navigate={navigate}/>;
  if (page === 'analisi-occ')           return <AnalisiOccupazione navigate={navigate}/>;
  if (page === 'registro-presenze')     return <RegistroPresenze navigate={navigate}/>;
  if (page === 'movimenti-scorte')      return <CreaMagazzino navigate={navigate} key="movimenti-scorte"/>;
  if (page === 'crea-magazzino')        return <CreaMagazzino navigate={navigate} autoOpen key="crea-magazzino"/>;
  if (page === 'movimenti-barcode')     return <MovimentiBarcode navigate={navigate}/>;
  if (page === 'preliminare')           return <PreliminareChiusura navigate={navigate}/>;
  if (page === 'registro-chiusure')     return <RegistroChiusure navigate={navigate}/>;
  if (page === 'bilanciamento-scorte')  return <BilanciamentoScorte navigate={navigate}/>;
  if (page === 'turni-personale')       return <TurniPersonale navigate={navigate}/>;
  if (page === 'cassa')                 return <Cassa navigate={navigate}/>;
  if (page === 'monitoraggio-cassa')    return <Cassa navigate={navigate}/>;
  if (page === 'i-miei-servizi')        return <IMieiServizi navigate={navigate}/>;
  if (page === 'crea-servizio')         return <CreaServizio navigate={navigate}/>;
  if (page.startsWith('crea-servizio:')) return <CreaServizio navigate={navigate} servizioId={page.slice('crea-servizio:'.length)} key={page}/>;
  if (page === 'i-miei-preventivi')     return <IMieiPreventivi navigate={navigate}/>;
  if (page === 'configura-servizio-preventivi') return <ConfiguraServizio navigate={navigate}/>;
  if (page === 'crea-preventivo')       return <CreaPreventivo navigate={navigate}/>;
  if (page.startsWith('crea-preventivo-template:')) return <CreaPreventivo navigate={navigate} templateId={page.slice('crea-preventivo-template:'.length)} key={page}/>;
  if (page === 'editor-template-soggiorno' || page.startsWith('editor-template-soggiorno:'))
    return <EditorTemplateSoggiorno navigate={navigate} param={page.slice('editor-template-soggiorno:'.length)} key={page}/>;
  if (page.startsWith('crea-preventivo:')) return <CreaPreventivo navigate={navigate} preventivoId={page.slice('crea-preventivo:'.length)} key={page}/>;
  if (page === 'centro-costo')          return <ImpostaCentroDiCosto navigate={navigate}/>;
  if (page.startsWith('centro-costo:'))  return <ImpostaCentroDiCosto navigate={navigate} scheda={page.slice('centro-costo:'.length) as 'centri' | 'liste' | 'matrice'} key={page}/>;
  if (page === 'archivio-personale' || page === 'archivio-personale:esterni')
    return <ArchivioPersonale navigate={navigate} vista={page.endsWith(':esterni') ? 'esterni' : 'dipendenti'} key={page}/>;
  if (page === 'crea-collaboratore-esterno') return <CollaboratoreEsterno navigate={navigate} key={page}/>;
  if (page.startsWith('nuovo-collaboratore-esterno:'))
    return <CollaboratoreEsterno navigate={navigate} fornitoreId={page.slice('nuovo-collaboratore-esterno:'.length)} key={page}/>;
  if (page.startsWith('modifica-collaboratore-esterno:'))
    return <CollaboratoreEsterno navigate={navigate} id={page.slice('modifica-collaboratore-esterno:'.length)} key={page}/>;
  if (page === 'archivio-contratti')    return <ArchivioContratti navigate={navigate}/>;
  if (page === 'benchmark-fin')         return <BenchmarkFinanziario navigate={navigate}/>;
  if (page === 'activity-based-cost')   return <ActivityBasedCost navigate={navigate}/>;
  if (page === 'inserisci-contratto-a') return <InserisciContrattoAcquisto navigate={navigate} key="ins-contr-a"/>;
  if (page === 'modifica-contratto-a')  return <InserisciContrattoAcquisto navigate={navigate} editing key="mod-contr-a"/>;
  if (page === 'miei-contratti-a')      return <MieiContrattiAcquisto navigate={navigate}/>;
  if (page === 'crea-anagrafica')       return <CreaAnagrafica navigate={navigate} key="crea-anag"/>;
  if (page === 'modifica-anagrafica')   return <CreaAnagrafica navigate={navigate} editing key="mod-anag"/>;
  if (page === 'assegna-obiettivo')     return <AssegnaObiettivo navigate={navigate}/>;
  if (page === 'monitoraggio-perf')     return <MonitoraggioPerformance navigate={navigate}/>;
  if (page === 'hr-overview')           return <HrOverview navigate={navigate}/>;
  if (page === 'profile-analysis' || page.startsWith('profile-analysis:')) {
    const id = Number(page.split(':')[1]);
    return <ProfileAnalysis navigate={navigate} dipendenteId={Number.isFinite(id) ? id : undefined} key={page}/>;
  }
  if (page === 'hr-note-spese')         return <NoteSpese navigate={navigate}/>;
  if (page === 'hr-note-spese-mese' || page.startsWith('hr-note-spese-mese:')) {
    const [, id, ym] = page.split(':');
    return <NotaSpeseMensile navigate={navigate} dipendenteId={id ? Number(id) : undefined} mese={ym} key={page}/>;
  }
  if (page === 'hr-cedolini')           return <Cedolini navigate={navigate}/>;
  if (page === 'hr-richieste-ferie')    return <RichiesteFerie navigate={navigate}/>;
  if (page === 'hr-piano-ferie')        return <PianoFerie navigate={navigate}/>;
  if (page === 'hr-timbrature')         return <Timbrature navigate={navigate}/>;
  if (page === 'hr-qr-kiosk')           return <QrKiosk navigate={navigate}/>;
  // Sibylla HR: una vista del modulo per pagina (la key azzera lo stato passando da una all'altra)
  if (SIBYLLA_HR_PAGES[page])           return <SibyllaHr view={SIBYLLA_HR_PAGES[page]} navigate={navigate} key={page}/>;
  if (page === 'budget-costi')          return <BudgetCosti navigate={navigate}/>;
  if (page === 'cabina-controllo')      return <CabinaControllo navigate={navigate}/>;
  if (page === 'conto-economico-segmentato') return <ContoEconomicoSegmentato navigate={navigate}/>;
  if (page === 'analisi-indici') return <AnalisiIndici navigate={navigate}/>;
  if (page === 'margin-waterfall') return <MarginWaterfall navigate={navigate}/>;
  if (page === 'budget-cabina')         return <CabinaControllo navigate={navigate}/>;
  if (page === 'budget-complessivo')    return <BudgetComplessivo navigate={navigate}/>;
  if (page === 'simulatore')            return <SimulatoriScenari navigate={navigate}/>;
  if (page === 'simulatori-scenari')    return <SimulatoriScenari navigate={navigate}/>;
  if (page === 'stato-camere')          return <StatoCamere navigate={navigate}/>;
  if (page === 'previsione-movimenti')  return <PrevisioneMovimenti navigate={navigate}/>;
  if (page === 'piano-camere')          return <PianoCamere navigate={navigate}/>;
  if (page === 'scheda-questura')       return <SchedaQuestura navigate={navigate}/>;
  if (page === 'log-sistema')           return <LogDiSistema navigate={navigate}/>;
  if (page === 'informazioni-struttura')return <InformazioniStruttura navigate={navigate}/>;
  if (page === 'app-op-utenze' || page === 'app-op-moduli') {
    // Menu App Op!: il pannello App Op! del Configuratore, sulla sezione scelta.
    apriSezioneAppOp(page === 'app-op-moduli' ? 'moduli' : 'utenze')
    return <Configuratore navigate={navigate} initialPane="app-op" key={page}/>;
  }
  if (page.startsWith('configuratore:')) return <Configuratore navigate={navigate} initialPane={page.slice('configuratore:'.length)} key={page}/>;
  if (page === 'configuratore')         return <Configuratore navigate={navigate}/>;
  // Human Resources › Configurazione: il Configuratore ristretto al gruppo Risorse umane
  if (page === 'hr-configurazione' || page.startsWith('hr-configurazione:')) {
    return <Configuratore navigate={navigate} group="risorse-umane" key={page}
      initialPane={page.includes(':') ? page.slice('hr-configurazione:'.length) : undefined}
      title="Configurazione HR"
      subtitle="Reparti, orari, turnistica, contratti, collaboratori esterni e integrazione con il software paghe"/>;
  }
  if (page === 'crea-struttura')        return <CreaStruttura navigate={navigate}/>;
  if (page === 'crea-outlet')           return <CreaStruttura navigate={navigate} autoOpenType="outlet"/>;
  if (page === 'monitoraggio-canali')   return <MonitoraggioCanali navigate={navigate}/>;
  if (page === 'interfacce')            return <Interfacce navigate={navigate}/>;
  if (page === 'inventario-camere')     return <InventarioCamere navigate={navigate}/>;
  if (page === 'riepilogo-bacheche')    return <RiepilogoBacheche navigate={navigate}/>;
  if (page === 'forniture')             return <Forniture navigate={navigate}/>;
  if (page === 'inventario-stanze')     return <Inventario navigate={navigate}/>;
  // Dispositivi › Totem (le vecchie pagine totem/pianifica/riepilogo portano alle nuove).
  // Pianificazione, spazi in vendita e diagnostica solo per chi possiede totem; Editor e Acquista spazi per tutti.
  if (page === 'i-miei-totem' || page === 'totem' || page === 'totem-adv') return <RichiedeTotem navigate={navigate} titolo="I miei totem"><IMieiTotem navigate={navigate}/></RichiedeTotem>;
  if (page.startsWith('totem-scheda:')) { const [id, tab] = page.slice('totem-scheda:'.length).split(':'); return <RichiedeTotem navigate={navigate} titolo="Scheda totem"><SchedaTotem navigate={navigate} totemId={id} tabIniziale={tab} key={page}/></RichiedeTotem>; }
  if (page === 'totem-gestione' || page.startsWith('totem-gestione:')) return <RichiedeTotem navigate={navigate} titolo="Gestisci e diagnostica"><GestioneDiagnostica navigate={navigate} totemId={page.split(':')[1]} key={page}/></RichiedeTotem>;
  if (page === 'totem-editor')          return <EditorPalinsesti navigate={navigate}/>;
  if (page.startsWith('totem-editor:')) { const [id, rit] = page.slice('totem-editor:'.length).split(':'); return <EditorPalinsesti navigate={navigate} progettoIniziale={id} ritorno={rit} key={page}/>; }
  if (page === 'gest-advertising' || page === 'pianifica-campagna' || page === 'riepilogo-campagna') return <RichiedeTotem navigate={navigate} titolo="Pianifica trasmissioni"><PianificaTrasmissioni navigate={navigate}/></RichiedeTotem>;
  if (page.startsWith('gest-advertising:')) return <RichiedeTotem navigate={navigate} titolo="Pianifica trasmissioni"><PianificaTrasmissioni navigate={navigate} totemId={page.slice('gest-advertising:'.length)} key={page}/></RichiedeTotem>;
  if (page === 'noleggia-spazi')        return <RichiedeTotem navigate={navigate} titolo="Spazi pubblicitari"><SpaziPubblicitari navigate={navigate}/></RichiedeTotem>;
  if (page === 'acquista-spazi' || page.startsWith('acquista-spazi:')) { const [vista, spot] = page.split(':').slice(1); return <AcquistaSpazi navigate={navigate} vistaIniziale={vista} spotIniziale={spot} key={page}/>; }
  // ── Food & Beverage ──
  // Tutte native: operative, configurazione e amministrazione della sezione.
  if (page === 'sala-ristorante') return <SalaRistoranteFb navigate={navigate}/>;
  if (page === 'gest-comanda')    return <GestioneComandaFb navigate={navigate}/>;
  if (page === 'libro-prenotazioni') return <LibroPrenotazioniFb navigate={navigate}/>;
  if (page === 'fb-ingredienti')  return <FbIngredienti navigate={navigate}/>;
  if (page === 'fb-food-cost')    return <FbFoodCost navigate={navigate}/>;
  // Magazzino della ristorazione (dati in Op, scheda 17 di sibylla-op)
  if (page === 'fb-mag-giacenze') return <MagGiacenze navigate={navigate}/>;
  if (page === 'fb-mag-articoli') return <MagArticoli navigate={navigate}/>;
  if (page === 'fb-mag-ricevi')   return <MagRicevi navigate={navigate}/>;
  if (page === 'fb-mag-movimenti') return <MagMovimenti navigate={navigate}/>;
  if (page === 'fb-mag-riordino') return <MagRiordino navigate={navigate}/>;
  if (page === 'fb-mag-ordini')   return <MagOrdini navigate={navigate}/>;
  if (page === 'fb-mag-ricette')  return <MagRicette navigate={navigate}/>;
  if (page === 'fb-mag-inventario') return <MagInventario navigate={navigate}/>;
  if (page === 'fb-mag-impostazioni') return <MagImpostazioni navigate={navigate}/>;
  if (page === 'fb-kds')          return <FbKds navigate={navigate}/>;
  if (page === 'fb-cassa')        return <FbCassa navigate={navigate}/>;
  if (page === 'ospiti-giorno')      return <OspitiGiornoFb navigate={navigate}/>;
  if (page === 'fb-dashboard')       return <DashboardFb navigate={navigate}/>;
  if (page === 'fb-outlet')          return <FbOutlet navigate={navigate}/>;
  if (page === 'fb-turni')           return <FbTurni navigate={navigate}/>;
  if (page === 'fb-tipi-menu')       return <FbTipiMenu navigate={navigate}/>;
  if (page === 'fb-categorie')       return <FbCategorie navigate={navigate}/>;
  if (page === 'fb-voci-menu')       return <FbVociMenu navigate={navigate}/>;
  if (page === 'fb-menu-giorno')     return <FbMenuGiorno navigate={navigate}/>;
  if (page === 'fb-web-menu')        return <FbWebMenu navigate={navigate}/>;
  if (page === 'fb-allergeni')       return <FbAllergeni navigate={navigate}/>;
  if (page === 'fb-categoria-ospite')return <FbCategorieCliente navigate={navigate}/>;
  if (page === 'fb-stampanti')       return <FbStampanti navigate={navigate}/>;
  if (page === 'fb-service-monitor') return <FbServiceMonitor navigate={navigate}/>;
  if (page === 'fb-config-email')    return <FbConfigEmail navigate={navigate}/>;
  if (page === 'fb-mobile-wallet')   return <FbMobileWallet navigate={navigate}/>;
  if (page === 'fb-utenti')          return <FbUtenti navigate={navigate}/>;
  if (page === 'fb-ruoli')           return <FbRuoli navigate={navigate}/>;
  if (page === 'fb-wallet-clienti')  return <FbWalletClienti navigate={navigate}/>;
  // Sale e tavoli: la pagina nativa configura le sale servite dalla sezione
  if (page === 'fb-sale-tavoli')  return <SaleTavoli navigate={navigate} editable/>;


  if (page === 'sysadmin')              return <SysadminIndex navigate={navigate}/>;
  if (page === 'gestione-aziende')      return <GestioneAziende navigate={navigate}/>;
  if (page === 'gestione-utenti')       return <GestioneUtenti navigate={navigate}/>;

  // ── Sub-app Agorà (pagine portate da Newagora) ──
  // Niente `key={page}` qui: vogliamo che AgoraShell PERSISTA fra le diverse
  // sub-rotte (la sua CartProvider tiene lo stato del carrello).
  // PathSync internamente reagisce al cambio di `initialPath` e naviga il
  // MemoryRouter alla nuova sub-rotta senza unmount.
  if (page in AGORA_PAGEID_TO_PATH) {
    return <AgoraShell initialPath={AGORA_PAGEID_TO_PATH[page]} navigate={navigate} />;
  }

  // ── Tutte le altre pagine portate da platform/Razor (~150) ──
  // Render uniforme con design system Sibylla + chiamata BE catch-all.
  const ported = renderPortedPage(page, navigate);
  if (ported) return ported;

  const crumbs = buildCrumbs(MENU, page) || [];
  const item   = crumbs[crumbs.length - 1];
  return <GenericPage item={item} page={page} modColor={getModuleColor(crumbs)} navigate={navigate}/>;
}
