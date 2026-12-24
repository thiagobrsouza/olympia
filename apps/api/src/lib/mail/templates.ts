// Modelos de e-mail em português, no tom informal e próximo do app (04-identidade).
import type { MailMessage } from './mailer.ts';

const escapeHtml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

interface Layout {
  to: string;
  subject: string;
  greeting: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footer: string;
}

function render({ to, subject, greeting, paragraphs, action, footer }: Layout): MailMessage {
  const text = [
    greeting,
    '',
    ...paragraphs.flatMap((paragraph) => [paragraph, '']),
    ...(action ? [`${action.label}: ${action.url}`, ''] : []),
    footer,
    '',
    'Equipe Olympia',
  ].join('\n');

  const html = `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;padding:24px;background:#FAF6F5;font-family:Arial,sans-serif;color:#1F2A24">
    <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:12px;padding:24px">
      <h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(greeting)}</h1>
      ${paragraphs.map((p) => `<p style="font-size:16px;line-height:24px">${escapeHtml(p)}</p>`).join('\n      ')}
      ${
        action
          ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#C93612;color:#FFFFFF;padding:12px 20px;border-radius:12px;text-decoration:none;font-weight:bold">${escapeHtml(action.label)}</a></p>
      <p style="font-size:13px;color:#5E6B64">Se o botão não abrir, copie este endereço: ${escapeHtml(action.url)}</p>`
          : ''
      }
      <p style="font-size:13px;color:#5E6B64">${escapeHtml(footer)}</p>
      <p style="font-size:13px;color:#5E6B64">Equipe Olympia</p>
    </div>
  </body>
</html>`;

  return { to, subject, text, html };
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export function verifyEmailMessage(to: string, name: string, url: string): MailMessage {
  return render({
    to,
    subject: 'Confirma seu e-mail no Olympia',
    greeting: `Oi, ${firstName(name)}!`,
    paragraphs: [
      'Que bom ter você por aqui. Falta só confirmar que este e-mail é seu.',
      'O link vale por 30 minutos e só funciona uma vez. Se ele vencer, é só pedir outro no app.',
    ],
    action: { label: 'Confirmar meu e-mail', url },
    footer: 'Se você não criou uma conta no Olympia, pode ignorar este e-mail.',
  });
}

export function resetPasswordMessage(to: string, name: string, url: string): MailMessage {
  return render({
    to,
    subject: 'Sua nova senha do Olympia',
    greeting: `Oi, ${firstName(name)}!`,
    paragraphs: [
      'Recebemos um pedido para trocar a sua senha.',
      'O link vale por 30 minutos e só funciona uma vez. Ao trocar a senha, todas as sessões abertas são encerradas.',
    ],
    action: { label: 'Criar nova senha', url },
    footer: 'Se não foi você, pode ignorar este e-mail: sua senha continua a mesma.',
  });
}

export function passwordChangedMessage(to: string, name: string): MailMessage {
  return render({
    to,
    subject: 'Sua senha do Olympia foi alterada',
    greeting: `Oi, ${firstName(name)}!`,
    paragraphs: [
      'A senha da sua conta acabou de ser alterada pelo app. As outras sessões abertas foram encerradas.',
    ],
    footer:
      'Se não foi você, use "Esqueci minha senha" na tela de entrar para criar uma nova agora mesmo.',
  });
}

export function confirmEmailChangeMessage(to: string, name: string, url: string): MailMessage {
  return render({
    to,
    subject: 'Confirma seu novo e-mail no Olympia',
    greeting: `Oi, ${firstName(name)}!`,
    paragraphs: [
      'Você pediu para usar este e-mail na sua conta do Olympia. Confirme para concluir a troca.',
      'O link vale por 30 minutos e só funciona uma vez. Até confirmar, o e-mail antigo continua valendo.',
    ],
    action: { label: 'Confirmar novo e-mail', url },
    footer: 'Se você não pediu isso, pode ignorar este e-mail: nada muda.',
  });
}

export function emailChangeRequestedMessage(
  to: string,
  name: string,
  newEmail: string,
): MailMessage {
  return render({
    to,
    subject: 'Pedido de troca de e-mail no Olympia',
    greeting: `Oi, ${firstName(name)}.`,
    paragraphs: [
      `Recebemos um pedido para trocar o e-mail da sua conta para ${newEmail}. A troca só acontece se o link enviado para o e-mail novo for confirmado.`,
    ],
    footer:
      'Se não foi você, troque sua senha no app (ou use "Esqueci minha senha") e o link deixa de valer.',
  });
}

export function accountDeletedMessage(to: string, name: string): MailMessage {
  return render({
    to,
    subject: 'Sua conta no Olympia foi excluída',
    greeting: `Oi, ${firstName(name)}.`,
    paragraphs: [
      'Como você pediu, sua conta e todos os seus dados foram apagados de forma definitiva.',
      'Cópias de segurança são descartadas em até 7 dias.',
    ],
    footer: 'Se quiser voltar, é só criar uma conta nova quando quiser.',
  });
}
