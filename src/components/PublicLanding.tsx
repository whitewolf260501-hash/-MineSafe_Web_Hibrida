import React, { useState, useEffect, useRef } from 'react';
import {
  Menu,
  X,
  ArrowRight,
  Radio,
  Router,
  Monitor,
  Activity,
  Thermometer,
  Droplets,
  Bell,
  Mail,
  Send,
  CheckCircle2,
  AlertCircle,
  Lock,
  Users,
  Camera,
  ChevronRight,
  LogIn,
  Sun,
  Moon,
  ShieldCheck,
  Copy,
  Check,
  FileText,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import {
  validateContactForm,
  buildContactMailtoHref,
  buildGmailComposeHref,
  buildOutlookComposeHref,
  composeContactEmailParts,
  CONTACT_EMAIL_TEMPLATES,
  ContactFormPayload,
  ContactTemplateId,
} from '../utils/contactValidation';
import nodeSensorsPhoto from '../assets/device-node-sensors.jpg';
import gatewayDevicePhoto from '../assets/device-gateway.jpg';
import mineDeploymentPhoto from '../assets/device-mine-deployment.jpg';
import architecturePlanPhoto from '../assets/device-architecture-plan.jpg';
import { LegalComplianceModal, LegalDocumentTab } from './LegalComplianceModal';

export interface TeamMemberSlot {
  id: string;
  name: string;
  role: string;
  bio?: string;
  photoUrl?: string;
}

/**
 * Fotografías del equipo industrial MineSafe y despliegue en galería incorporadas
 * para exhibición pública oficial en la portada de MineSafe.
 */
export const APPROVED_MEDIA = {
  heroPrototypePhotoUrl: mineDeploymentPhoto as string,
  nodePhotoUrl: nodeSensorsPhoto as string,
  gatewayPhotoUrl: gatewayDevicePhoto as string,
  architecturePlanPhotoUrl: architecturePlanPhoto as string,
};

export const APPROVED_TEAM_MEMBERS: TeamMemberSlot[] = [];

interface PublicLandingProps {
  onGoToLogin: () => void;
  onGoToPanel?: () => void;
  isAuthenticated?: boolean;
  authenticatedUserName?: string;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
}

const OFFICIAL_CONTACT_EMAIL = (import.meta.env.VITE_PUBLIC_CONTACT_EMAIL || 'minesafe99@gmail.com').trim();
const OFFICIAL_CONTACT_ENDPOINT = (import.meta.env.VITE_PUBLIC_CONTACT_ENDPOINT || '').trim();

const NAV_ITEMS = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'producto', label: 'Nuestro producto' },
  { id: 'como-funciona', label: 'Cómo funciona' },
  { id: 'quienes-somos', label: 'Quiénes somos' },
  { id: 'contacto', label: 'Contacto' },
];

export const PublicLanding: React.FC<PublicLandingProps> = ({
  onGoToLogin,
  onGoToPanel,
  isAuthenticated = false,
  authenticatedUserName,
  theme = 'dark',
  onToggleTheme,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalModalTab, setLegalModalTab] = useState<LegalDocumentTab | null>(null);
  const defaultTemplate = CONTACT_EMAIL_TEMPLATES[0];
  const [selectedTemplateId, setSelectedTemplateId] = useState<ContactTemplateId>(defaultTemplate.id);
  const [formState, setFormState] = useState<ContactFormPayload>({
    name: '',
    organization: '',
    email: '',
    subject: defaultTemplate.subject,
    message: defaultTemplate.body,
    templateId: defaultTemplate.id,
    website: '',
  });
  const [formErrors, setFormErrors] = useState<
    Partial<Record<'name' | 'organization' | 'email' | 'subject' | 'message' | 'form', string>>
  >({});
  const [submitStatus, setSubmitStatus] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [isSendingContact, setIsSendingContact] = useState(false);
  const [copiedEmailField, setCopiedEmailField] = useState<'address' | 'full' | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ src: string; alt: string; caption: string } | null>(null);
  const lastSentRef = useRef<number>(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxMedia) {
          setLightboxMedia(null);
        } else if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, lightboxMedia]);

  const scrollToSection = (sectionId: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const hasOfficialChannel = Boolean(OFFICIAL_CONTACT_EMAIL || OFFICIAL_CONTACT_ENDPOINT);
  const composedEmail = composeContactEmailParts(OFFICIAL_CONTACT_EMAIL, formState);
  const gmailComposeHref = OFFICIAL_CONTACT_EMAIL
    ? buildGmailComposeHref(OFFICIAL_CONTACT_EMAIL, formState)
    : '';
  const outlookComposeHref = OFFICIAL_CONTACT_EMAIL
    ? buildOutlookComposeHref(OFFICIAL_CONTACT_EMAIL, formState)
    : '';
  const mailtoComposeHref = OFFICIAL_CONTACT_EMAIL
    ? buildContactMailtoHref(OFFICIAL_CONTACT_EMAIL, formState)
    : '';
  const directGmailHref = OFFICIAL_CONTACT_EMAIL
    ? buildGmailComposeHref(OFFICIAL_CONTACT_EMAIL, {
        subject: defaultTemplate.subject,
        message: defaultTemplate.body,
      })
    : '';

  const applyEmailTemplate = (templateId: ContactTemplateId) => {
    const tpl = CONTACT_EMAIL_TEMPLATES.find((t) => t.id === templateId) || defaultTemplate;
    setSelectedTemplateId(tpl.id);
    setFormState((prev) => ({
      ...prev,
      templateId: tpl.id,
      subject: tpl.subject,
      message: tpl.body,
    }));
    setFormErrors((prev) => ({ ...prev, subject: undefined, message: undefined }));
    setSubmitStatus(null);
  };

  const copyTextToClipboard = async (text: string, kind: 'address' | 'full') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedEmailField(kind);
      setTimeout(() => setCopiedEmailField((prev) => (prev === kind ? null : prev)), 2500);
      if (kind === 'full') {
        setSubmitStatus({
          type: 'success',
          text: `Correo completo copiado (Para: ${OFFICIAL_CONTACT_EMAIL}, Asunto y Mensaje). Solo pégalo en tu gestor de correo.`,
        });
      }
    } catch {
      setSubmitStatus({
        type: 'info',
        text: `No se pudo copiar automáticamente. Destinatario oficial: ${OFFICIAL_CONTACT_EMAIL}`,
      });
    }
  };

  const validateBeforeClientOpen = (e: React.MouseEvent<HTMLAnchorElement>, channelLabel: string) => {
    setSubmitStatus(null);
    const validation = validateContactForm(formState, lastSentRef.current, Date.now(), 5_000);
    setFormErrors(validation.errors);
    if (!validation.valid) {
      e.preventDefault();
      return;
    }
    lastSentRef.current = Date.now();
    setSubmitStatus({
      type: 'success',
      text: `Se abrió ${channelLabel} con Para (${OFFICIAL_CONTACT_EMAIL}), Asunto y Mensaje prellenados. Solo presiona "Enviar" en tu correo.`,
    });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus(null);

    const validation = validateContactForm(formState, lastSentRef.current, Date.now(), 5_000);
    setFormErrors(validation.errors);
    if (!validation.valid) return;

    if (!hasOfficialChannel) {
      setSubmitStatus({
        type: 'info',
        text: 'El correo oficial de contacto aún está pendiente de confirmación por el equipo. No se registró ningún envío.',
      });
      return;
    }

    if (OFFICIAL_CONTACT_ENDPOINT) {
      setIsSendingContact(true);
      try {
        const response = await fetch(OFFICIAL_CONTACT_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            name: formState.name.trim(),
            organization: formState.organization.trim(),
            email: formState.email.trim(),
            subject: composedEmail.subject,
            message: composedEmail.body,
          }),
        });
        if (!response.ok) {
          throw new Error('No fue posible entregar la solicitud al canal configurado.');
        }
        lastSentRef.current = Date.now();
        setFormState({
          name: '',
          organization: '',
          email: '',
          subject: defaultTemplate.subject,
          message: defaultTemplate.body,
          templateId: defaultTemplate.id,
          website: '',
        });
        setFormErrors({});
        setSubmitStatus({
          type: 'success',
          text: 'Consulta enviada correctamente al equipo de MineSafe.',
        });
      } catch (err: any) {
        setSubmitStatus({
          type: 'error',
          text:
            err?.message ||
            'Ocurrió un error al enviar el mensaje. Utiliza el botón de Gmail, Outlook o App de Correo.',
        });
      } finally {
        setIsSendingContact(false);
      }
      return;
    }

    // Si presionan Enter en el formulario, redirigir con el correo ya formateado
    if (gmailComposeHref) {
      lastSentRef.current = Date.now();
      const link = document.createElement('a');
      link.href = gmailComposeHref;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
      setSubmitStatus({
        type: 'success',
        text: `Se abrió Gmail con Para (${OFFICIAL_CONTACT_EMAIL}), Asunto y Mensaje cargados. Solo presiona "Enviar".`,
      });
    }
  };

  const focusRing =
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14B8A6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A]';
  const lightFocusRing =
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-white';

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F8FAFC] dark:bg-[#090f1d] text-[#0F172A] dark:text-slate-100 flex flex-col font-sans selection:bg-[#0D9488] selection:text-[#FFFFFF] transition-colors">
      {/* Saltar al contenido principal (accesibilidad teclado) */}
      <a
        href="#inicio"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#0F172A] focus:text-[#FFFFFF] focus:ring-2 focus:ring-[#14B8A6] text-sm font-semibold"
      >
        Ir al contenido principal
      </a>

      {/* ================================================================
          ENCABEZADO (AZUL GRAFITO + ACENTO TURQUESA)
         ================================================================ */}
      <header className="sticky top-0 z-50 bg-[#131E31]/95 backdrop-blur-md border-b border-[#253349] text-[#F8FAFC] shadow-sm">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between gap-2 sm:gap-4">
            {/* Logotipo MineSafe */}
            <a
              href="#inicio"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('inicio');
              }}
              className={`flex items-center gap-2.5 rounded-lg py-1 pr-2 ${focusRing}`}
            >
              <span
                aria-hidden="true"
                className="w-9 h-9 rounded-lg bg-[#0D9488] flex items-center justify-center text-[#FFFFFF] shadow-sm shrink-0"
              >
                <Radio className="w-5 h-5" />
              </span>
              <span className="text-lg font-extrabold tracking-tight text-[#F8FAFC]">
                Mine<span className="text-[#2DD4BF]">Safe</span>
              </span>
            </a>

            {/* Navegación Desktop */}
            <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-1">
              {NAV_ITEMS.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection(item.id);
                  }}
                  className={`px-3 py-2 text-sm font-medium text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap ${focusRing}`}
                >
                  {item.label}
                </a>
              ))}
            </nav>

            {/* Acciones Desktop & Tablet */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-[#334155] bg-[#1E293B] hover:bg-[#334155] text-[#E2E8F0] transition-colors cursor-pointer ${focusRing}`}
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-4 h-4 text-amber-400" />
                      <span>Claro</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-4 h-4 text-[#2DD4BF]" />
                      <span>Oscuro</span>
                    </>
                  )}
                </button>
              )}
              {isAuthenticated && onGoToPanel ? (
                <button
                  type="button"
                  onClick={onGoToPanel}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-[#FFFFFF] transition-colors cursor-pointer whitespace-nowrap ${focusRing}`}
                >
                  <LogIn className="w-4 h-4" />
                  <span>Ir al panel{authenticatedUserName ? ` (${authenticatedUserName.split(' ')[0]})` : ''}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoToLogin}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-[#FFFFFF] transition-colors shadow-sm cursor-pointer whitespace-nowrap ${focusRing}`}
                >
                  <Lock className="w-4 h-4" />
                  <span>Iniciar sesión</span>
                </button>
              )}
              {/* Botón hamburguesa para tablets (768px - 1023px) donde la nav desktop está oculta */}
              <button
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-controls="public-mobile-nav"
                aria-label={mobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className={`lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#1E293B] border border-[#334155] ${focusRing}`}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>

            {/* Botones Móvil (< 768px) */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              {onToggleTheme && (
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
                  className={`min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#1E293B] border border-[#334155] ${focusRing}`}
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-[#2DD4BF]" />}
                </button>
              )}
              <button
                type="button"
                onClick={isAuthenticated && onGoToPanel ? onGoToPanel : onGoToLogin}
                className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-[#FFFFFF] transition-colors whitespace-nowrap ${focusRing}`}
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>{isAuthenticated && onGoToPanel ? 'Ir al panel' : 'Iniciar sesión'}</span>
              </button>
              <button
                type="button"
                aria-expanded={mobileMenuOpen}
                aria-controls="public-mobile-nav"
                aria-label={mobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#1E293B] ${focusRing}`}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Menú Móvil / Tablet Desplegable */}
        {mobileMenuOpen && (
          <nav
            id="public-mobile-nav"
            aria-label="Navegación móvil"
            className="lg:hidden bg-[#0F172A] border-t border-[#253349] px-4 py-3 space-y-1 max-h-[calc(100dvh-4rem)] overflow-y-auto"
          >
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection(item.id);
                }}
                className={`block px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-medium text-[#E2E8F0] hover:bg-[#1E293B] hover:text-[#2DD4BF] transition-colors ${focusRing}`}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        {/* ================================================================
            SECCIÓN PRINCIPAL (HERO)
           ================================================================ */}
        <section
          id="inicio"
          className="bg-gradient-to-b from-[#131E31] via-[#17253B] to-[#1E2E46] text-[#F8FAFC] border-b border-[#253349]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Mensaje principal y acciones (primero en móvil y columna izquierda en escritorio) */}
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2DD4BF]">
                  Seguridad Minera Industrial · Chile
                </p>

                <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight leading-[1.12] text-[#FFFFFF]">
                  MineSafe — Monitoreo ambiental IoT para operaciones mineras
                </h1>

                <p className="text-base sm:text-lg text-[#CBD5E1] leading-relaxed max-w-xl">
                  MineSafe integra equipamiento industrial de telemetría ambiental, umbrales configurables y gestión centralizada de alertas en una plataforma empresarial para equipos de faena.
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 pt-2">
                  <button
                    type="button"
                    onClick={() => scrollToSection('contacto')}
                    className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-semibold bg-[#0D9488] hover:bg-[#0F766E] text-[#FFFFFF] transition-colors shadow-sm cursor-pointer ${focusRing}`}
                  >
                    <span>Contactar a MineSafe</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>

                  <a
                    href="#producto"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('producto');
                    }}
                    className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold border border-[#334155] bg-[#1E293B]/60 hover:bg-[#1E293B] text-[#E2E8F0] transition-colors ${focusRing}`}
                  >
                    <span>Conocer el producto</span>
                  </a>
                </div>
              </div>

              {/* Espacio visual del equipamiento industrial (debajo en móvil, derecha en escritorio) */}
              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-[#2C3E57] bg-[#0F172A]/90 p-5 sm:p-6 shadow-xl space-y-4">
                  {APPROVED_MEDIA.heroPrototypePhotoUrl ? (
                    <figure className="space-y-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxMedia({
                            src: APPROVED_MEDIA.heroPrototypePhotoUrl,
                            alt: 'Despliegue del equipo MineSafe en galería subterránea con nodos a 0 m, 50 m y 100 m y gateway con antena',
                            caption: 'Despliegue subterráneo de nodos ambientales y gateway MineSafe en galería (puntos a 0 m, 50 m y 100 m).',
                          })
                        }
                        className={`block w-full text-left rounded-xl overflow-hidden border border-[#253349] hover:border-[#2DD4BF]/60 transition-colors cursor-zoom-in ${focusRing}`}
                        title="Ampliar fotografía del despliegue"
                      >
                        <img
                          src={APPROVED_MEDIA.heroPrototypePhotoUrl}
                          alt="Despliegue del equipo MineSafe en galería subterránea con nodos a 0 m, 50 m y 100 m y gateway con antena"
                          className="w-full aspect-[16/10] object-cover"
                        />
                      </button>
                      <figcaption className="text-xs text-[#94A3B8]">
                        Despliegue en galería subterránea: estación de monitoreo y gateway con antena en cabecera (0 m) y nodos distribuidos a 50 m y 100 m.
                      </figcaption>
                    </figure>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#334155] bg-[#131E31] aspect-[16/10] flex flex-col items-center justify-center p-6 text-center">
                      <div className="w-12 h-12 rounded-xl bg-[#0D9488]/15 border border-[#0D9488]/40 text-[#2DD4BF] flex items-center justify-center mb-3">
                        <Camera className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-semibold text-[#F8FAFC]">
                        Equipamiento industrial MineSafe
                      </p>
                      <p className="text-xs text-[#94A3B8] mt-1.5 max-w-sm leading-relaxed">
                        Fotografía oficial del equipo ambiental y gateway en operación minera.
                      </p>
                    </div>
                  )}

                  {/* Resumen de demostración ilustrativo (sin identificadores ni faenas reales) */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-xl bg-[#162235] border border-[#253349] p-3.5">
                      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                        <span>Temperatura (demo)</span>
                        <Thermometer className="w-4 h-4 text-[#2DD4BF]" />
                      </div>
                      <p className="mt-1.5 text-xl font-bold font-mono text-[#FFFFFF] tabular-nums">
                        22.4 °C
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#162235] border border-[#253349] p-3.5">
                      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                        <span>Humedad relativa (demo)</span>
                        <Droplets className="w-4 h-4 text-[#2DD4BF]" />
                      </div>
                      <p className="mt-1.5 text-xl font-bold font-mono text-[#FFFFFF] tabular-nums">
                        48 %
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#94A3B8]">
                    Valores ilustrativos de demostración para mostrar el formato de lectura ambiental.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            NUESTRO PRODUCTO
           ================================================================ */}
        <section id="producto" className="py-16 sm:py-20 bg-[#F8FAFC] dark:bg-[#0b1220] border-b border-[#E2E8F0] dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0F766E] dark:text-[#2DD4BF]">
                Nuestro producto
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                Solución integral de hardware industrial y plataforma web
              </h2>
              <p className="mt-3 text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                Cada componente cumple una función clave dentro del sistema MineSafe: capturar variables del entorno en galería, concentrar su transmisión y habilitar el monitoreo continuo para los equipos autorizados.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* 01. Nodo ambiental */}
              <article className="lg:col-span-6 bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <span className="text-xs font-mono font-bold text-[#0F766E] dark:text-[#2DD4BF] tracking-widest">
                      01 · CAPTURA EN TERRENO
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/60 border border-[#99F6E4] dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center">
                      <Radio className="w-5 h-5" />
                    </div>
                  </div>
                  <h3 className="text-xl font-bold text-[#0F172A] dark:text-white">Nodo Ambiental MineSafe</h3>
                  <p className="mt-2.5 text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                    Equipo compacto de monitoreo ambiental diseñado para medir gases, material particulado, temperatura y humedad directamente en frentes de trabajo.
                  </p>
                </div>

                <div className="mt-6">
                  {APPROVED_MEDIA.nodePhotoUrl ? (
                    <figure className="space-y-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxMedia({
                            src: APPROVED_MEDIA.nodePhotoUrl,
                            alt: 'Nodo ambiental MineSafe montado en roca con pantalla TFT, sensor de gas MQ-2, módulo PM2.5 y sensor DHT11',
                            caption: 'Nodo ambiental MineSafe: pantalla TFT 1.8", sensor de gases MQ-2 (superior), cámara óptica de polvo PM2.5 (centro) y módulo de temperatura/humedad DHT11 (inferior).',
                          })
                        }
                        className={`block w-full text-left rounded-xl overflow-hidden border border-[#E2E8F0] hover:border-[#0D9488] transition-colors cursor-zoom-in ${lightFocusRing}`}
                        title="Ampliar fotografía del nodo y sus sensores"
                      >
                        <img
                          src={APPROVED_MEDIA.nodePhotoUrl}
                          alt="Nodo ambiental MineSafe montado en roca con pantalla TFT, sensor de gas MQ-2, módulo PM2.5 y sensor DHT11"
                          className="w-full h-60 object-cover object-center"
                        />
                      </button>
                      <figcaption className="text-xs text-[#64748B] leading-relaxed">
                        Carcasa con pantalla TFT 1.8&quot; y sensores integrados en el lateral: gas MQ-2 (superior), polvo óptico PM2.5 (centro) y temperatura/humedad DHT11 (inferior).
                      </figcaption>
                    </figure>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 flex items-center gap-3 text-xs text-[#64748B]">
                      <Camera className="w-4 h-4 text-[#0F766E] shrink-0" />
                      <span>Espacio preparado para fotografía autorizada del nodo sensor físico.</span>
                    </div>
                  )}
                </div>
              </article>

              {/* 02. Gateway */}
              <article className="lg:col-span-6 bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 sm:p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4 mb-5">
                    <span className="text-xs font-mono font-bold text-[#0F766E] dark:text-[#2DD4BF] tracking-widest">
                      02 · CONCENTRACIÓN Y ENVÍO
                    </span>
                    <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/60 border border-[#99F6E4] dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center">
                      <Router className="w-5 h-5" />
                    </div>
                  </div>
                  <h3 className="text-xl font-bold text-[#0F172A] dark:text-white">Gateway Concentrador</h3>
                  <p className="mt-2.5 text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                    Unidad concentradora encargada de enlazar múltiples nodos de sector, transmitir telemetría hacia la nube y propagar comandos de alarma sonora y lumínica en terreno.
                  </p>
                </div>

                <div className="mt-6">
                  {APPROVED_MEDIA.gatewayPhotoUrl ? (
                    <figure className="space-y-2">
                      <button
                        type="button"
                        onClick={() =>
                          setLightboxMedia({
                            src: APPROVED_MEDIA.gatewayPhotoUrl,
                            alt: 'Gateway concentrador MineSafe con antena externa, pantalla TFT y módulo ESP32-C3 montado en galería subterránea',
                            caption: 'Gateway MineSafe (ESP32-C3 + ESP-NOW) con antena externa, pantalla TFT de estado, puerto de programación e interruptor lateral montado en galería.',
                          })
                        }
                        className={`block w-full text-left rounded-xl overflow-hidden border border-[#E2E8F0] hover:border-[#0D9488] transition-colors cursor-zoom-in ${lightFocusRing}`}
                        title="Ampliar fotografía del gateway MineSafe"
                      >
                        <img
                          src={APPROVED_MEDIA.gatewayPhotoUrl}
                          alt="Gateway concentrador MineSafe con antena externa, pantalla TFT y módulo ESP32-C3 montado en galería subterránea"
                          className="w-full h-60 object-cover object-center"
                        />
                      </button>
                      <figcaption className="text-xs text-[#64748B] leading-relaxed">
                        Carcasa física del Gateway (ESP32-C3 / ESP-NOW) con antena superior, pantalla TFT de estado, puerto lateral e interruptor de encendido.
                      </figcaption>
                    </figure>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-4 flex items-center gap-3 text-xs text-[#64748B]">
                      <Camera className="w-4 h-4 text-[#0F766E] shrink-0" />
                      <span>Espacio preparado para fotografía autorizada del gateway de enlace.</span>
                    </div>
                  )}
                </div>
              </article>

              {/* 03. Plataforma web */}
              <article className="lg:col-span-12 bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                <div className="lg:col-span-5 space-y-3">
                  <span className="text-xs font-mono font-bold text-[#0F766E] dark:text-[#2DD4BF] tracking-widest block">
                    03 · CONSULTA Y SEGUIMIENTO
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/60 border border-[#99F6E4] dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center shrink-0">
                      <Monitor className="w-5 h-5" />
                    </div>
                    <h3 className="text-xl font-bold text-[#0F172A] dark:text-white">Plataforma Web Empresarial</h3>
                  </div>
                  <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                    Sistema centralizado para supervisar sectores, gestionar cuadrillas, configurar umbrales críticos y auditar cada evento de seguridad con trazabilidad completa.
                  </p>
                  <ul className="pt-2 space-y-2 text-sm text-[#334155] dark:text-slate-300">
                    <li className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                      <span>Visualización en tiempo real de variables ambientales por sector</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                      <span>Configuración de umbrales, alertas tempranas y bitácora auditable</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                      <span>Control de acceso multiempresa por rol operativo y jerarquía</span>
                    </li>
                  </ul>
                </div>

                {/* Captura de demostración explícitamente identificada (Temperatura y Humedad, sin PII/IPs) */}
                <div className="lg:col-span-7">
                  <div className="rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-950 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] dark:border-slate-800 pb-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
                          Vista de demostración · Temperatura y Humedad
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                          Datos ilustrativos de ejemplo (sin nombres personales, faenas reales ni identificadores internos)
                        </p>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#0F766E] dark:text-teal-300 bg-[#CCFBF1] dark:bg-teal-950/70 px-2.5 py-1 rounded-md">
                        Estado de ejemplo: Estable
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div className="bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-slate-300">
                          <span>Temperatura ambiente</span>
                          <Thermometer className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                        </div>
                        <p className="mt-2 text-2xl font-extrabold font-mono text-[#0F172A] dark:text-white tabular-nums">
                          22.4 °C
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                          Umbral preventivo de ejemplo: 28.0 °C
                        </p>
                      </div>

                      <div className="bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-xl p-4">
                        <div className="flex items-center justify-between text-xs font-semibold text-[#475569] dark:text-slate-300">
                          <span>Humedad relativa</span>
                          <Droplets className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                        </div>
                        <p className="mt-2 text-2xl font-extrabold font-mono text-[#0F172A] dark:text-white tabular-nums">
                          48 %
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                          Umbral preventivo de ejemplo: 75 %
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ================================================================
            CÓMO FUNCIONA
           ================================================================ */}
        <section id="como-funciona" className="py-16 sm:py-20 bg-[#FFFFFF] dark:bg-[#090f1d] border-b border-[#E2E8F0] dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0F766E] dark:text-[#2DD4BF]">
                Cómo funciona
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                Recorrido de la lectura desde el nodo hasta la consulta web
              </h2>
              <p className="mt-3 text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                El nodo toma la lectura. El gateway la envía. La plataforma muestra el estado del sector y permite coordinar alertas en tiempo real.
              </p>
            </div>

            <ol
              aria-label="Flujo de arquitectura MineSafe"
              className="grid grid-cols-1 md:grid-cols-4 gap-4 relative"
            >
              {[
                {
                  step: '01',
                  title: 'Nodo ambiental',
                  desc: 'Captura las señales ambientales en el punto de monitoreo mediante sus sensores.',
                  icon: <Radio className="w-5 h-5" />,
                },
                {
                  step: '02',
                  title: 'Gateway',
                  desc: 'Concentra las lecturas recibidas desde el nodo y las transmite hacia el servicio en la nube.',
                  icon: <Router className="w-5 h-5" />,
                },
                {
                  step: '03',
                  title: 'Plataforma web',
                  desc: 'Recibe la información de forma autenticada, evalúa umbrales y actualiza el estado operativo.',
                  icon: <Monitor className="w-5 h-5" />,
                },
                {
                  step: '04',
                  title: 'Consulta de lecturas y eventos',
                  desc: 'El equipo autorizado revisa valores recientes, eventos registrados y estado del dispositivo.',
                  icon: <Activity className="w-5 h-5" />,
                },
              ].map((item, idx, arr) => (
                <li
                  key={item.step}
                  className="relative bg-[#F8FAFC] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-5 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs font-mono font-bold text-[#0F766E] dark:text-[#2DD4BF]">{item.step}</span>
                      <span className="w-9 h-9 rounded-lg bg-[#FFFFFF] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 text-[#0D9488] dark:text-[#2DD4BF] flex items-center justify-center">
                        {item.icon}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#0F172A] dark:text-white">{item.title}</h3>
                    <p className="mt-2 text-sm text-[#475569] dark:text-slate-300 leading-relaxed">{item.desc}</p>
                  </div>

                  {idx < arr.length - 1 && (
                    <div
                      aria-hidden="true"
                      className="hidden md:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-[#FFFFFF] dark:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-[#0D9488] dark:text-[#2DD4BF]"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  )}
                </li>
              ))}
            </ol>

            {/* Plan operativo y despliegue en todos los sectores (superficie y subterráneo) */}
            {APPROVED_MEDIA.architecturePlanPhotoUrl && (
              <div className="mt-10 rounded-2xl border border-[#E2E8F0] bg-[#0F172A] p-5 sm:p-7 shadow-lg text-[#F8FAFC]">
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#2DD4BF]">
                      Plan operativo en faena
                    </p>
                    <h3 className="mt-1 text-xl sm:text-2xl font-bold text-[#FFFFFF]">
                      Arquitectura de cobertura integral en superficie y sectores subterráneos
                    </h3>
                    <p className="mt-1.5 text-sm text-[#CBD5E1] max-w-3xl leading-relaxed">
                      Despliegue proyectado en malla inalámbrica ESP-NOW cada 50 metros conectando los nodos ambientales de superficie y galerías con gateways hacia la plataforma web y sistema de alertas.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#2DD4BF] bg-[#131E31] border border-[#253349] px-3 py-1.5 rounded-lg self-start md:self-auto shrink-0">
                    Clic en la imagen para ampliar
                  </span>
                </div>

                <figure className="space-y-3">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxMedia({
                        src: APPROVED_MEDIA.architecturePlanPhotoUrl,
                        alt: 'Arquitectura general y plan operativo MineSafe con despliegue de nodos cada 50 metros en superficie y sectores subterráneos conectados a gateways, Firebase y plataforma web',
                        caption: 'MineSafe — Arquitectura general y plan operativo: red en malla ESP-NOW entre nodos cada 50 m en superficie y niveles subterráneos, gateways, Firebase y plataforma de alertas.',
                      })
                    }
                    className={`block w-full text-left rounded-xl overflow-hidden border border-[#253349] hover:border-[#2DD4BF]/60 transition-colors cursor-zoom-in ${focusRing}`}
                    title="Ampliar diagrama de arquitectura y plan operativo"
                  >
                    <img
                      src={APPROVED_MEDIA.architecturePlanPhotoUrl}
                      alt="Arquitectura general y plan operativo MineSafe con despliegue de nodos cada 50 metros en superficie y sectores subterráneos conectados a gateways, Firebase y plataforma web"
                      className="w-full h-auto object-cover"
                    />
                  </button>
                  <figcaption className="text-xs text-[#94A3B8] leading-relaxed">
                    Esquema operativo multisector: nodos ambientales interconectados (~50 m) con enrutamiento redundante hacia gateways en superficie y niveles subterráneos, transmisión en tiempo real y alertas tempranas.
                  </figcaption>
                </figure>
              </div>
            )}
          </div>
        </section>

        {/* ================================================================
            QUIÉNES SOMOS
           ================================================================ */}
        <section id="quienes-somos" className="py-16 sm:py-20 bg-[#F8FAFC] dark:bg-[#0b1220] border-b border-[#E2E8F0] dark:border-slate-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-6 space-y-4">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0F766E] dark:text-[#2DD4BF]">
                  Quiénes somos
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                  Tecnología chilena especializada en seguridad ambiental minera
                </h2>
                <p className="text-base text-[#334155] dark:text-slate-300 leading-relaxed">
                  MineSafe es una empresa de tecnología industrial enfocada en elevar los estándares de seguridad operacional en la minería chilena. Diseñamos e integramos equipamiento IoT robusto y software de monitoreo continuo para proteger cuadrillas en superficie y galerías subterráneas.
                </p>
              </div>

              <div className="lg:col-span-6">
                {APPROVED_TEAM_MEMBERS.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {APPROVED_TEAM_MEMBERS.map((member) => (
                      <div
                        key={member.id}
                        className="bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-xl p-4 flex items-start gap-3"
                      >
                        {member.photoUrl ? (
                          <img
                            src={member.photoUrl}
                            alt={member.name}
                            className="w-12 h-12 rounded-lg object-cover shrink-0 border border-[#E2E8F0] dark:border-slate-700"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-[#F0FDFA] dark:bg-teal-950 text-[#0F766E] dark:text-[#2DD4BF] flex items-center justify-center font-bold shrink-0">
                            {member.name.charAt(0)}
                          </div>
                        )}
                        <div>
                          <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">{member.name}</h3>
                          <p className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{member.role}</p>
                          {member.bio && <p className="text-xs text-[#475569] dark:text-slate-400 mt-1">{member.bio}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-[#FFFFFF] dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-2xl p-6 space-y-4">
                    <div className="flex items-center gap-2.5 text-[#0F172A] dark:text-white font-bold text-sm">
                      <ShieldCheck className="w-5 h-5 text-[#0D9488] dark:text-[#2DD4BF]" />
                      <span>Compromiso operacional en faena</span>
                    </div>
                    <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                      Acompañamos a empresas mineras en todo el ciclo de implementación: despliegue de hardware en terreno, configuración de jerarquías de faena y cuadrillas, soporte técnico continuo y trazabilidad auditable de incidentes ambientales.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                      <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800">
                        <p className="font-bold text-[#0F172A] dark:text-white">Despliegue en terreno</p>
                        <p className="text-[#64748B] dark:text-slate-400 mt-0.5">Nodos y gateways listos para galerías y superficie.</p>
                      </div>
                      <div className="p-3 rounded-xl bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800">
                        <p className="font-bold text-[#0F172A] dark:text-white">Soporte corporativo</p>
                        <p className="text-[#64748B] dark:text-slate-400 mt-0.5">Gestión multiempresa con control de acceso por rol.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================
            CONTACTO
           ================================================================ */}
        <section id="contacto" className="py-16 sm:py-20 bg-[#FFFFFF] dark:bg-[#090f1d]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-5">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#0F766E] dark:text-[#2DD4BF]">
                  Contacto
                </p>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] dark:text-white">
                  Conversa con el equipo comercial y técnico de MineSafe
                </h2>
                <p className="text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                  ¿Deseas implementar monitoreo ambiental continuo o evaluar el equipamiento MineSafe para tu operación? Escríbenos directamente.
                </p>

                {OFFICIAL_CONTACT_EMAIL ? (
                  <div className="p-4 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/40 border border-[#99F6E4] dark:border-teal-800/70 space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
                      Correo oficial de contacto MineSafe
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a
                        href={directGmailHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-white hover:text-[#0F766E] dark:hover:text-[#2DD4BF] underline underline-offset-4 break-all ${lightFocusRing}`}
                      >
                        <Mail className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
                        <span>{OFFICIAL_CONTACT_EMAIL}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => copyTextToClipboard(OFFICIAL_CONTACT_EMAIL, 'address')}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#FFFFFF] dark:bg-slate-900 border border-[#99F6E4] dark:border-teal-800 text-[#0F766E] dark:text-[#2DD4BF] hover:bg-[#CCFBF1]/50 dark:hover:bg-teal-900/40 transition-colors cursor-pointer ${lightFocusRing}`}
                      >
                        {copiedEmailField === 'address' ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-[#475569] dark:text-slate-300">
                      Elige una plantilla a la derecha, completa tus datos y presiona <strong>Enviar por Gmail</strong>, <strong>Outlook</strong> o tu <strong>App de Correo</strong>: se abrirá listo con destinatario, asunto y texto completo.
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 space-y-1.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#334155] dark:text-slate-200">
                      Canal de correo oficial MineSafe
                    </p>
                    <p className="text-sm text-[#475569] dark:text-slate-300">
                      Configuración pendiente en el entorno de despliegue.
                    </p>
                  </div>
                )}

                <div className="p-4 rounded-xl border border-[#E2E8F0] dark:border-slate-800 bg-[#F8FAFC] dark:bg-slate-900 text-xs text-[#475569] dark:text-slate-300 space-y-1.5">
                  <p className="font-semibold text-[#0F172A] dark:text-white">Acceso para organizaciones habilitadas</p>
                  <p>
                    El ingreso al panel de monitoreo utiliza cuentas creadas por un responsable autorizado. La consulta pública no crea cuentas ni entrega acceso a telemetría privada.
                  </p>
                </div>
              </div>

              {/* Redactor en formato de correo electrónico con plantillas precargadas */}
              <div className="lg:col-span-7">
                <form
                  onSubmit={handleContactSubmit}
                  noValidate
                  className="bg-[#FFFFFF] dark:bg-slate-900 border border-[#CBD5E1] dark:border-slate-700 rounded-2xl shadow-lg overflow-hidden"
                >
                  {/* Barra superior estilo ventana de correo */}
                  <div className="bg-[#131E31] text-[#F8FAFC] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#253349]">
                    <div className="flex items-center gap-2 text-sm font-bold">
                      <Mail className="w-4 h-4 text-[#2DD4BF]" />
                      <span>Nuevo mensaje de correo</span>
                    </div>
                    <span className="text-[11px] font-medium text-[#94A3B8]">
                      Se abrirá prellenado en tu cliente de correo
                    </span>
                  </div>

                  {/* Selector rápido de plantillas para facilitar el envío */}
                  <div className="px-4 sm:px-6 py-3 bg-[#F8FAFC] dark:bg-slate-950/70 border-b border-[#E2E8F0] dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#334155] dark:text-slate-200">
                        <FileText className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                        <span>Plantilla rápida (selecciona una para rellenar el correo):</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => applyEmailTemplate(selectedTemplateId)}
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] dark:text-[#2DD4BF] hover:underline cursor-pointer ${lightFocusRing}`}
                        title="Volver a cargar el texto original de esta plantilla"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restaurar</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {CONTACT_EMAIL_TEMPLATES.map((tpl) => {
                        const isSelected = selectedTemplateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyEmailTemplate(tpl.id)}
                            className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#0D9488] border-[#0D9488] text-[#FFFFFF] shadow-sm'
                                : 'bg-[#FFFFFF] dark:bg-slate-900 border-[#CBD5E1] dark:border-slate-700 text-[#334155] dark:text-slate-200 hover:border-[#0D9488] dark:hover:border-[#2DD4BF]'
                            } ${lightFocusRing}`}
                          >
                            <div className="font-bold leading-tight truncate">{tpl.label}</div>
                            <div
                              className={`text-[10px] mt-0.5 truncate ${
                                isSelected ? 'text-[#CCFBF1]' : 'text-[#64748B] dark:text-slate-400'
                              }`}
                            >
                              {tpl.shortDesc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Campo trampa anti-spam oculto para lectores humanos */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="contact-website">Sitio web</label>
                    <input
                      id="contact-website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={formState.website}
                      onChange={(e) => setFormState((prev) => ({ ...prev, website: e.target.value }))}
                    />
                  </div>

                  {/* Encabezados estilo correo: Para / De / Asunto */}
                  <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 px-4 sm:px-6">
                    {/* Fila PARA */}
                    <div className="py-2.5 flex flex-wrap items-center gap-2 text-sm">
                      <span className="w-16 text-xs font-semibold text-[#64748B] dark:text-slate-400 shrink-0">
                        Para:
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F0FDFA] dark:bg-teal-950/60 border border-[#99F6E4] dark:border-teal-800 text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                        <Mail className="w-3.5 h-3.5" />
                        <span>{OFFICIAL_CONTACT_EMAIL || 'Sin configurar'}</span>
                      </span>
                    </div>

                    {/* Fila DE (Nombre, Empresa y Correo del cliente) */}
                    <div className="py-3 space-y-2.5">
                      <span className="block text-xs font-semibold text-[#64748B] dark:text-slate-400">
                        Tus datos (se agregan automáticamente como firma del correo):
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label htmlFor="contact-name" className="sr-only">
                            Nombre
                          </label>
                          <input
                            id="contact-name"
                            type="text"
                            required
                            placeholder="Tu nombre completo *"
                            value={formState.name}
                            onChange={(e) => {
                              setFormState((prev) => ({ ...prev, name: e.target.value }));
                              if (formErrors.name) setFormErrors((prev) => ({ ...prev, name: undefined }));
                            }}
                            className={`w-full px-3 py-2 text-xs sm:text-sm bg-[#F8FAFC] dark:bg-slate-950 border rounded-lg text-[#0F172A] dark:text-white placeholder-[#94A3B8] ${
                              formErrors.name ? 'border-[#E11D48]' : 'border-[#CBD5E1] dark:border-slate-700'
                            } ${lightFocusRing}`}
                          />
                          {formErrors.name && (
                            <p className="mt-1 text-[11px] text-[#BE123C] dark:text-rose-400">{formErrors.name}</p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="contact-org" className="sr-only">
                            Empresa o Institución
                          </label>
                          <input
                            id="contact-org"
                            type="text"
                            required
                            placeholder="Empresa o faena *"
                            value={formState.organization}
                            onChange={(e) => {
                              setFormState((prev) => ({ ...prev, organization: e.target.value }));
                              if (formErrors.organization) {
                                setFormErrors((prev) => ({ ...prev, organization: undefined }));
                              }
                            }}
                            className={`w-full px-3 py-2 text-xs sm:text-sm bg-[#F8FAFC] dark:bg-slate-950 border rounded-lg text-[#0F172A] dark:text-white placeholder-[#94A3B8] ${
                              formErrors.organization ? 'border-[#E11D48]' : 'border-[#CBD5E1] dark:border-slate-700'
                            } ${lightFocusRing}`}
                          />
                          {formErrors.organization && (
                            <p className="mt-1 text-[11px] text-[#BE123C] dark:text-rose-400">
                              {formErrors.organization}
                            </p>
                          )}
                        </div>

                        <div>
                          <label htmlFor="contact-email" className="sr-only">
                            Correo electrónico
                          </label>
                          <input
                            id="contact-email"
                            type="email"
                            required
                            placeholder="tu@empresa.cl *"
                            value={formState.email}
                            onChange={(e) => {
                              setFormState((prev) => ({ ...prev, email: e.target.value }));
                              if (formErrors.email) setFormErrors((prev) => ({ ...prev, email: undefined }));
                            }}
                            className={`w-full px-3 py-2 text-xs sm:text-sm bg-[#F8FAFC] dark:bg-slate-950 border rounded-lg text-[#0F172A] dark:text-white placeholder-[#94A3B8] ${
                              formErrors.email ? 'border-[#E11D48]' : 'border-[#CBD5E1] dark:border-slate-700'
                            } ${lightFocusRing}`}
                          />
                          {formErrors.email && (
                            <p className="mt-1 text-[11px] text-[#BE123C] dark:text-rose-400">{formErrors.email}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Fila ASUNTO */}
                    <div className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                      <label
                        htmlFor="contact-subject"
                        className="w-16 text-xs font-semibold text-[#64748B] dark:text-slate-400 shrink-0"
                      >
                        Asunto:
                      </label>
                      <div className="flex-1">
                        <input
                          id="contact-subject"
                          type="text"
                          required
                          placeholder="Asunto del correo"
                          value={formState.subject || ''}
                          onChange={(e) => {
                            setFormState((prev) => ({ ...prev, subject: e.target.value }));
                            if (formErrors.subject) setFormErrors((prev) => ({ ...prev, subject: undefined }));
                          }}
                          className={`w-full px-2.5 py-1.5 text-sm font-medium bg-transparent border rounded-lg text-[#0F172A] dark:text-white placeholder-[#94A3B8] ${
                            formErrors.subject
                              ? 'border-[#E11D48]'
                              : 'border-transparent hover:border-[#CBD5E1] dark:hover:border-slate-700 focus:border-[#0D9488] focus:bg-[#F8FAFC] dark:focus:bg-slate-950'
                          } ${lightFocusRing}`}
                        />
                        {formErrors.subject && (
                          <p className="mt-1 text-[11px] text-[#BE123C] dark:text-rose-400">{formErrors.subject}</p>
                        )}
                      </div>
                    </div>

                    {/* Cuerpo del correo */}
                    <div className="py-3 space-y-2">
                      <label htmlFor="contact-message" className="sr-only">
                        Cuerpo del correo
                      </label>
                      <textarea
                        id="contact-message"
                        rows={8}
                        required
                        placeholder="Escribe tu mensaje aquí o selecciona una plantilla arriba..."
                        value={formState.message}
                        onChange={(e) => {
                          setFormState((prev) => ({ ...prev, message: e.target.value }));
                          if (formErrors.message) setFormErrors((prev) => ({ ...prev, message: undefined }));
                        }}
                        className={`w-full px-3 py-2.5 text-sm leading-relaxed bg-[#F8FAFC] dark:bg-slate-950 border rounded-xl text-[#0F172A] dark:text-white placeholder-[#94A3B8] resize-y font-sans ${
                          formErrors.message ? 'border-[#E11D48]' : 'border-[#E2E8F0] dark:border-slate-800'
                        } ${lightFocusRing}`}
                      />
                      {formErrors.message && (
                        <p className="text-[11px] text-[#BE123C] dark:text-rose-400">{formErrors.message}</p>
                      )}

                      {/* Vista previa compacta de la firma automática */}
                      <div className="px-3 py-2 rounded-lg bg-[#F8FAFC] dark:bg-slate-950/60 border border-dashed border-[#CBD5E1] dark:border-slate-800 text-[11px] text-[#64748B] dark:text-slate-400">
                        <span className="font-semibold text-[#334155] dark:text-slate-300">Firma incluida al enviar: </span>
                        {formState.name.trim() || 'Tu nombre'} · {formState.organization.trim() || 'Tu empresa'} ·{' '}
                        {formState.email.trim() || 'tu@empresa.cl'}
                      </div>
                    </div>
                  </div>

                  {/* Mensajes de estado y errores */}
                  {(formErrors.form || submitStatus) && (
                    <div className="px-4 sm:px-6 pb-3 space-y-2">
                      {formErrors.form && (
                        <div className="p-3 rounded-lg bg-[#FFF1F2] dark:bg-rose-950/50 border border-[#FECDD3] dark:border-rose-800 text-xs text-[#BE123C] dark:text-rose-300 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{formErrors.form}</span>
                        </div>
                      )}

                      {submitStatus && (
                        <div
                          role="status"
                          className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                            submitStatus.type === 'success'
                              ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#A7F3D0] dark:border-emerald-800 text-[#047857] dark:text-emerald-300'
                              : submitStatus.type === 'error'
                              ? 'bg-[#FFF1F2] dark:bg-rose-950/50 border-[#FECDD3] dark:border-rose-800 text-[#BE123C] dark:text-rose-300'
                              : 'bg-[#F0FDFA] dark:bg-teal-950/50 border-[#99F6E4] dark:border-teal-800 text-[#0F766E] dark:text-teal-300'
                          }`}
                        >
                          {submitStatus.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 shrink-0" />
                          )}
                          <span>{submitStatus.text}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Barra inferior de acciones de envío (Gmail, Outlook, App de Correo, Copiar) */}
                  <div className="px-4 sm:px-6 py-3.5 bg-[#F8FAFC] dark:bg-slate-950/80 border-t border-[#E2E8F0] dark:border-slate-800 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {OFFICIAL_CONTACT_ENDPOINT ? (
                        <button
                          type="submit"
                          disabled={isSendingContact}
                          className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-[#FFFFFF] transition-colors cursor-pointer ${lightFocusRing}`}
                        >
                          <Send className="w-4 h-4" />
                          <span>{isSendingContact ? 'Enviando...' : 'Enviar correo ahora'}</span>
                        </button>
                      ) : (
                        <>
                          <a
                            href={gmailComposeHref || '#contacto'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => validateBeforeClientOpen(e, 'Gmail')}
                            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold bg-[#0D9488] hover:bg-[#0F766E] text-[#FFFFFF] shadow-sm transition-colors ${lightFocusRing}`}
                          >
                            <Send className="w-4 h-4" />
                            <span>Enviar con Gmail</span>
                            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                          </a>

                          <a
                            href={outlookComposeHref || '#contacto'}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => validateBeforeClientOpen(e, 'Outlook Web')}
                            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#FFFFFF] dark:bg-slate-900 hover:bg-[#F1F5F9] dark:hover:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 transition-colors ${lightFocusRing}`}
                          >
                            <Mail className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
                            <span>Outlook Web</span>
                          </a>

                          <a
                            href={mailtoComposeHref || '#contacto'}
                            onClick={(e) => validateBeforeClientOpen(e, 'tu app de correo')}
                            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm font-semibold bg-[#FFFFFF] dark:bg-slate-900 hover:bg-[#F1F5F9] dark:hover:bg-slate-800 border border-[#CBD5E1] dark:border-slate-700 text-[#0F172A] dark:text-slate-100 transition-colors ${lightFocusRing}`}
                          >
                            <Mail className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                            <span>App de Correo</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => copyTextToClipboard(composedEmail.fullFormattedText, 'full')}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-semibold text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-[#E2E8F0]/60 dark:hover:bg-slate-800 transition-colors cursor-pointer sm:ml-auto ${lightFocusRing}`}
                            title="Copiar Para, Asunto y Cuerpo del correo al portapapeles"
                          >
                            {copiedEmailField === 'full' ? (
                              <>
                                <Check className="w-4 h-4 text-[#059669] dark:text-emerald-400" />
                                <span>¡Correo copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                <span>Copiar texto</span>
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </div>

                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      El botón abre tu servicio de correo ya redactado con destinatario, asunto y plantilla completa; solo debes confirmar el envío desde tu cuenta.
                    </p>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ================================================================
          PIE DE PÁGINA
         ================================================================ */}
      <footer className="bg-[#0F172A] border-t border-[#1E293B] text-[#CBD5E1] py-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#F8FAFC]">
              <span>MineSafe</span>
              <span className="text-[#475569]">·</span>
              <span className="font-medium text-[#94A3B8]">Seguridad y Telemetría Ambiental Minera</span>
            </div>
            <p className="text-xs text-[#94A3B8] max-w-xl">
              Privacidad: esta portada pública no recopila telemetría operativa ni expone datos de faenas. Los datos enviados mediante el formulario de contacto se utilizan únicamente para responder consultas comerciales y técnicas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setLegalModalTab('privacidad')}
              className={`text-[#CBD5E1] hover:text-[#2DD4BF] transition-colors cursor-pointer ${focusRing}`}
            >
              Política de Privacidad
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('terminos')}
              className={`text-[#CBD5E1] hover:text-[#2DD4BF] transition-colors cursor-pointer ${focusRing}`}
            >
              Términos de Uso
            </button>
            <button
              type="button"
              onClick={() => setLegalModalTab('ciberseguridad')}
              className={`text-[#CBD5E1] hover:text-[#2DD4BF] transition-colors cursor-pointer ${focusRing}`}
            >
              Aviso Ley 21.663 / 21.459
            </button>
            <a
              href="#contacto"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('contacto');
              }}
              className={`text-[#CBD5E1] hover:text-[#2DD4BF] transition-colors ${focusRing}`}
            >
              Contacto
            </a>
            <button
              type="button"
              onClick={isAuthenticated && onGoToPanel ? onGoToPanel : onGoToLogin}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC] border border-[#334155] transition-colors cursor-pointer ${focusRing}`}
            >
              <Lock className="w-3.5 h-3.5 text-[#2DD4BF]" />
              <span>{isAuthenticated && onGoToPanel ? 'Ir al panel' : 'Iniciar sesión'}</span>
            </button>
          </div>
        </div>
      </footer>

      <LegalComplianceModal
        isOpen={Boolean(legalModalTab)}
        initialTab={legalModalTab || 'privacidad'}
        onClose={() => setLegalModalTab(null)}
        theme={theme}
      />

      {/* Lightbox accesible para inspeccionar las fotografías del dispositivo y sensores */}
      {lightboxMedia && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista ampliada de fotografía del equipamiento MineSafe"
          onClick={() => setLightboxMedia(null)}
          className="fixed inset-0 z-[70] bg-[#020617]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl w-full bg-[#0F172A] border border-[#334155] rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#1E293B]">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#2DD4BF]">
                Equipamiento Industrial MineSafe
              </span>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                aria-label="Cerrar vista ampliada"
                className={`p-1.5 rounded-lg text-[#CBD5E1] hover:text-[#FFFFFF] hover:bg-[#1E293B] cursor-pointer ${focusRing}`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#020617] flex items-center justify-center p-2 sm:p-4">
              <img
                src={lightboxMedia.src}
                alt={lightboxMedia.alt}
                className="max-h-[75vh] w-auto object-contain rounded-lg"
              />
            </div>
            <div className="px-4 py-3 border-t border-[#1E293B] text-xs sm:text-sm text-[#CBD5E1]">
              {lightboxMedia.caption}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
