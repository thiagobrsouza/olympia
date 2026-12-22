import { describe, expect, it } from 'vitest';
import { testConfig } from '../../../test/helpers.ts';
import { createMemoryMailer, createSmtpMailer } from './mailer.ts';
import { accountDeletedMessage, resetPasswordMessage, verifyEmailMessage } from './templates.ts';

describe('modelos de e-mail', () => {
  it('confirmação de e-mail traz o primeiro nome e o link em texto e HTML', () => {
    const message = verifyEmailMessage(
      'ana@exemplo.com',
      'Ana Souza',
      'https://app.test/v?token=abc',
    );
    expect(message.subject).toBe('Confirma seu e-mail no Olympia');
    expect(message.text).toContain('Oi, Ana!');
    expect(message.text).toContain('https://app.test/v?token=abc');
    expect(message.html).toContain('href="https://app.test/v?token=abc"');
    expect(message.html).toContain('lang="pt-BR"');
  });

  it('escapa o nome no HTML', () => {
    const message = resetPasswordMessage('x@y.z', '<b>Eva</b>', 'https://app.test/r');
    expect(message.html).toContain('&lt;b&gt;Eva&lt;/b&gt;');
    expect(message.html).not.toContain('<b>Eva');
  });

  it('exclusão de conta não tem link', () => {
    const message = accountDeletedMessage('x@y.z', 'Bia');
    expect(message.text).toContain('apagados de forma definitiva');
    expect(message.html).not.toContain('<a ');
  });
});

describe('mailer em memória', () => {
  it('guarda os e-mails enviados', async () => {
    const mailer = createMemoryMailer();
    await mailer.send(verifyEmailMessage('a@b.c', 'Ana', 'https://x'));
    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.lastTo('a@b.c')?.subject).toContain('Confirma');
    expect(mailer.lastTo('outro@b.c')).toBeUndefined();
  });
});

describe('mailer SMTP (integração com o Mailpit)', () => {
  it('entrega o e-mail ao Mailpit', async () => {
    const config = testConfig();
    const uiPort = process.env.MAILPIT_UI_PORT ?? '8026';
    const to = `teste-${Date.now()}-${Math.random().toString(36).slice(2)}@olympia.test`;
    await createSmtpMailer(config.smtp).send(verifyEmailMessage(to, 'Ana', 'https://app.test/v'));

    const search = await fetch(
      `http://localhost:${uiPort}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`,
    );
    const result = (await search.json()) as { messages: { Subject: string }[] };
    expect(result.messages[0]?.Subject).toBe('Confirma seu e-mail no Olympia');
  });
});
