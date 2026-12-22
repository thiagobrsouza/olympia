// Envio de e-mail atrás de uma interface (ADR-018): SMTP em dev/produção, memória nos testes.
import nodemailer from 'nodemailer';
import type { Config } from '../../config.ts';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** SMTP via Nodemailer. Em desenvolvimento aponta para o Mailpit (http://localhost:8026). */
export function createSmtpMailer(smtp: Config['smtp']): Mailer {
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: smtp.auth,
  });
  return {
    async send(message) {
      await transport.sendMail({ from: smtp.from, ...message });
    },
  };
}

/** Guarda os e-mails numa lista, para os testes conferirem o que seria enviado. */
export function createMemoryMailer() {
  const outbox: MailMessage[] = [];
  return {
    outbox,
    async send(message: MailMessage) {
      outbox.push(message);
    },
    /** Último e-mail enviado para o endereço, ou undefined. */
    lastTo(to: string) {
      return outbox.findLast((message) => message.to === to);
    },
  };
}

export type MemoryMailer = ReturnType<typeof createMemoryMailer>;
