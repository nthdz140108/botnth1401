import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAutoDownloadCommand, handleDownloadZalo } from '../src/service-debug/api-crawl/download/auto-download.js';
import { rememberOutboundMessage } from '../src/api-zalo/outbound-message-registry.js';
import { getGlobalPrefix } from '../src/service-debug/service.js';

test('enabling autodownload in an inactive community explains the bot gate without changing it', async () => {
  const sent = [];
  const api = { sendMessage: async (payload) => { sent.push(payload.msg); return {}; } };
  const message = { threadId: 'inactive-community', type: 1, data: {
    uidFrom: 'admin-user', dName: 'Admin', content: `${getGlobalPrefix()}atd on`,
  } };
  const settings = { 'inactive-community': { activeBot: false, enableDownload: false } };
  await handleAutoDownloadCommand(api, message, 'atd', settings);
  assert.equal(settings['inactive-community'].enableDownload, true);
  assert.equal(settings['inactive-community'].activeBot, false);
  assert.ok(sent.some(text => text.includes(`${getGlobalPrefix()}bot on`)), 'must explain how to enable the stopped bot');
});

test('autodownload does not create a job while the community bot is stopped', async () => {
  const message = { threadId: 'stopped-community', type: 1, data: {
    uidFrom: 'member', msgId: 'stopped-community-link', content: 'https://vt.tiktok.com/abc/',
  } };
  const result = await handleDownloadZalo({}, message,
    { 'stopped-community': { activeBot: false, enableDownload: true } }, false, {
      handleReply: async () => false, handleLegacyReply: async () => false,
      runPlatformDownload: async () => assert.fail('stopped bot must not download'),
    });
  assert.equal(result, false);
});

test('self/member text and href previews each create one job; disabled, echo and commands create none', async () => {
  const jobs = [];
  const dependencies = { handleReply: async () => false, handleLegacyReply: async () => false,
    sendReaction: async () => {}, runPlatformDownload: async (...args) => { jobs.push(args[2]); return true; } };
  const api = { sendMessage: async () => assert.fail('unexpected warning') };
  const settings = { g: { enableDownload: true } };
  const link = 'https://vt.tiktok.com/abc/';
  for (const self of [true, false]) for (const preview of [true, false]) {
    const message = { threadId: 'g', type: 1, isSelf: self, data: { uidFrom: 'user', msgId: `${self}-${preview}`, content: preview ? { title: 'TikTok', href: link } : link } };
    assert.equal(await handleDownloadZalo(api, message, settings, self, dependencies), true);
    await handleDownloadZalo(api, message, settings, self, dependencies);
  }
  assert.equal(jobs.length, 4);
  const echo = { threadId: 'g', data: { uidFrom: 'user', cliMsgId: 'client-echo', content: link } };
  rememberOutboundMessage('admin', 'g', { clientId: 'client-echo' });
  await handleDownloadZalo(api, echo, settings, true, dependencies);
  for (const content of [link, { title: `${getGlobalPrefix()}tt ${link}`, href: link }]) {
    await handleDownloadZalo(api, { threadId: 'g', data: { msgId: Math.random(), uidFrom: 'user', content } }, { g: { enableDownload: false } }, false, dependencies);
  }
  await handleDownloadZalo(api, { threadId: 'g', data: { msgId: 'cmd', content: { title: `${getGlobalPrefix()}tt ${link}`, href: link } } }, settings, true, dependencies);
  await handleDownloadZalo(api, { threadId: 'g', data: { msgId: 'video-echo', content: { title: link, href: 'https://zalo.cdn/video' } } }, settings, true, dependencies);
  assert.equal(jobs.length, 4);
});
