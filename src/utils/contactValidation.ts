export type ContactTemplateId = 'cotizacion' | 'demo' | 'soporte' | 'general';

export interface ContactEmailTemplate {
  id: ContactTemplateId;
  label: string;
  shortDesc: string;
  subject: string;
  body: string;
}

export const CONTACT_EMAIL_TEMPLATES: ContactEmailTemplate[] = [
  {
    id: 'cotizacion',
    label: 'Cotización / Arriendo',
    shortDesc: 'Equipos y planes mensuales',
    subject: 'Solicitud de cotización MineSafe — Monitoreo ambiental IoT',
    body: [
      'Estimado equipo de MineSafe,',
      '',
      'Solicito información comercial y cotización para implementar monitoreo ambiental continuo en nuestra operación:',
      '',
      '• Tipo de faena (subterránea / rajo abierto): ',
      '• Cantidad estimada de nodos y/o gateways: ',
      '• Región / ubicación de la faena: ',
      '• Modalidad de interés (arriendo mensual / piloto / compra): ',
      '',
      'Quedo atento a su respuesta para coordinar una reunión.',
    ].join('\n'),
  },
  {
    id: 'demo',
    label: 'Demostración en Faena',
    shortDesc: 'Prueba técnica del sistema',
    subject: 'Solicitud de demostración técnica — Plataforma y nodos MineSafe',
    body: [
      'Estimado equipo de MineSafe,',
      '',
      'Nos gustaría coordinar una demostración en vivo de los nodos ambientales, enlace ESP-NOW y plataforma web de alertas para nuestro equipo:',
      '',
      '• Fechas u horarios disponibles: ',
      '• Áreas interesadas (Prevención, Operaciones, TI): ',
      '• Variables prioritarias (Gas MQ-2, PM2.5, Temperatura, Humedad): ',
      '',
      'Quedo atento a su confirmación.',
    ].join('\n'),
  },
  {
    id: 'soporte',
    label: 'Soporte Técnico',
    shortDesc: 'Consultas de instalación o red',
    subject: 'Consulta técnica / soporte operacional — MineSafe',
    body: [
      'Estimado equipo técnico de MineSafe,',
      '',
      'Escribo para realizar una consulta técnica relacionada con instalación, conectividad o configuración:',
      '',
      '• Detalle de la consulta o requerimiento: ',
      '• Sector / condiciones de red en terreno: ',
      '• Teléfono de contacto (opcional): ',
      '',
      'Muchas gracias de antemano.',
    ].join('\n'),
  },
  {
    id: 'general',
    label: 'Consulta General',
    shortDesc: 'Mensaje libre',
    subject: 'Consulta comercial MineSafe',
    body: [
      'Estimado equipo de MineSafe,',
      '',
      'Me contacto para consultar lo siguiente:',
      '',
    ].join('\n'),
  },
];

export interface ContactFormPayload {
  name: string;
  organization: string;
  email: string;
  subject?: string;
  message: string;
  templateId?: ContactTemplateId;
  website?: string; // Honeypot field (must remain empty)
}

export interface ContactValidationResult {
  valid: boolean;
  errors: Partial<Record<'name' | 'organization' | 'email' | 'subject' | 'message' | 'form', string>>;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateContactForm(
  payload: ContactFormPayload,
  lastSentTimestamp?: number,
  nowMs: number = Date.now(),
  cooldownMs: number = 30_000
): ContactValidationResult {
  const errors: ContactValidationResult['errors'] = {};

  if (payload.website && payload.website.trim().length > 0) {
    errors.form = 'Solicitud bloqueada por verificación automática.';
    return { valid: false, errors };
  }

  if (lastSentTimestamp && nowMs - lastSentTimestamp < cooldownMs) {
    const remainingSec = Math.ceil((cooldownMs - (nowMs - lastSentTimestamp)) / 1000);
    errors.form = `Espera ${remainingSec} segundos antes de enviar una nueva consulta.`;
    return { valid: false, errors };
  }

  const name = payload.name.trim();
  const org = payload.organization.trim();
  const email = payload.email.trim();
  const subject = (payload.subject ?? '').trim();
  const message = payload.message.trim();

  if (name.length < 2 || name.length > 100) {
    errors.name = 'Ingresa un nombre válido (entre 2 y 100 caracteres).';
  }

  if (org.length < 2 || org.length > 120) {
    errors.organization = 'Indica la empresa o institución (entre 2 y 120 caracteres).';
  }

  if (!EMAIL_REGEX.test(email) || email.length > 160) {
    errors.email = 'Ingresa un correo electrónico válido.';
  }

  if (payload.subject !== undefined && (subject.length < 3 || subject.length > 160)) {
    errors.subject = 'Ingresa un asunto válido (entre 3 y 160 caracteres).';
  }

  if (message.length < 10 || message.length > 2000) {
    errors.message = 'Describe brevemente tu consulta (mínimo 10 caracteres).';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface ComposedEmailParts {
  to: string;
  subject: string;
  body: string;
  fullFormattedText: string;
}

export function composeContactEmailParts(
  officialEmail: string,
  payload?: Partial<ContactFormPayload>
): ComposedEmailParts {
  const cleanTarget = officialEmail.trim();
  const cleanName = payload?.name?.trim() || '';
  const cleanOrg = payload?.organization?.trim() || '';
  const cleanEmail = payload?.email?.trim() || '';
  const cleanMsg = payload?.message?.trim() || '';
  const rawSubject = payload?.subject?.trim() || '';

  let subject = rawSubject;
  if (!subject) {
    subject = cleanOrg
      ? `Consulta MineSafe — ${cleanOrg}`
      : 'Consulta comercial MineSafe';
  } else if (cleanOrg && !subject.toLowerCase().includes(cleanOrg.toLowerCase())) {
    subject = `${subject} — ${cleanOrg}`;
  }

  const signatureLines = [
    cleanName ? `Nombre: ${cleanName}` : '',
    cleanOrg ? `Empresa / Institución: ${cleanOrg}` : '',
    cleanEmail ? `Correo de respuesta: ${cleanEmail}` : '',
  ].filter(Boolean);

  const bodySections: string[] = [];
  if (cleanMsg) {
    bodySections.push(cleanMsg);
  }
  if (signatureLines.length > 0) {
    bodySections.push(['---', 'Datos de contacto:', ...signatureLines].join('\n'));
  }

  const body = bodySections.join('\n\n');
  const fullFormattedText = [
    `Para: ${cleanTarget}`,
    `Asunto: ${subject}`,
    '',
    body,
  ].join('\n');

  return {
    to: cleanTarget,
    subject,
    body,
    fullFormattedText,
  };
}

export function buildContactMailtoHref(
  officialEmail: string,
  payload?: Partial<ContactFormPayload>
): string {
  const cleanTarget = officialEmail.trim();
  if (!cleanTarget || !EMAIL_REGEX.test(cleanTarget)) return '';

  const { subject, body } = composeContactEmailParts(cleanTarget, payload);
  const queryParts = [`subject=${encodeURIComponent(subject)}`];
  if (body) {
    queryParts.push(`body=${encodeURIComponent(body)}`);
  }

  return `mailto:${cleanTarget}?${queryParts.join('&')}`;
}

export function buildGmailComposeHref(
  officialEmail: string,
  payload?: Partial<ContactFormPayload>
): string {
  const cleanTarget = officialEmail.trim();
  if (!cleanTarget || !EMAIL_REGEX.test(cleanTarget)) return '';

  const { subject, body } = composeContactEmailParts(cleanTarget, payload);
  const params = [
    'view=cm',
    'fs=1',
    `to=${encodeURIComponent(cleanTarget)}`,
    `su=${encodeURIComponent(subject)}`,
    `body=${encodeURIComponent(body)}`,
  ];
  return `https://mail.google.com/mail/?${params.join('&')}`;
}

export function buildOutlookComposeHref(
  officialEmail: string,
  payload?: Partial<ContactFormPayload>
): string {
  const cleanTarget = officialEmail.trim();
  if (!cleanTarget || !EMAIL_REGEX.test(cleanTarget)) return '';

  const { subject, body } = composeContactEmailParts(cleanTarget, payload);
  const params = [
    `to=${encodeURIComponent(cleanTarget)}`,
    `subject=${encodeURIComponent(subject)}`,
    `body=${encodeURIComponent(body)}`,
  ];
  return `https://outlook.live.com/mail/0/deeplink/compose?${params.join('&')}`;
}
