import { useState, type FormEvent } from 'react';
import { Layouts, Page, useFetchClient, useNotification } from '@strapi/strapi/admin';
import { Box, Button, Field, Flex, Link, TextInput, Typography } from '@strapi/design-system';
import { messageOf, useLoad, type Status, type Voices } from './api';
import { VoicePicker } from './voice-picker';

interface Account {
  email?: string;
  plan?: string;
  creditsLeft?: number;
}

const Settings = () => {
  const { put } = useFetchClient();
  const { toggleNotification } = useNotification();
  const { data: loaded, error: loadError } = useLoad<Status>('/settings');
  const [saved, setSaved] = useState<Status>();
  const status = saved ?? loaded;
  const { data: account, error: accountError, reload } = useLoad<Account>(status?.connected ? '/account' : null);
  const { data: voices } = useLoad<Voices>(status?.connected ? '/voices' : null);
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async (body: { apiKey?: string; defaultVoiceId?: string }, message: string) => {
    setBusy(true);
    setError('');
    try {
      const response: any = await put('/lazybird/settings', body);
      setSaved(response.data.data);
      setApiKey('');
      if (body.apiKey) reload();
      toggleNotification({ type: 'success', message });
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  if (loadError) return <Page.Error />;
  if (!status) return <Page.Loading />;

  return (
    <Page.Main>
      <Page.Title>Narration</Page.Title>
      <Layouts.Header title="Narration" subtitle="Turn entries into audio with Lazybird voices" />
      <Layouts.Content>
        <Flex direction="column" alignItems="stretch" gap={6}>
          <Box background="neutral0" hasRadius shadow="filterShadow" padding={6}>
            <Flex direction="column" alignItems="stretch" gap={4}>
              <Typography variant="delta" tag="h2">Lazybird account</Typography>
              {status.connected && account && (
                <Typography>
                  Connected as {account.email}. {account.plan} plan, {account.creditsLeft?.toLocaleString()} voice credits left.
                </Typography>
              )}
              {status.connected && accountError && <Typography textColor="danger600">{accountError}</Typography>}
              {status.fromEnv ? (
                <Typography textColor="neutral600">The API key comes from your server's configuration, so it can't be changed here.</Typography>
              ) : (
                <form
                  onSubmit={(event: FormEvent) => {
                    event.preventDefault();
                    save({ apiKey }, 'Lazybird is connected.');
                  }}
                >
                  <Flex direction="column" alignItems="flex-start" gap={4}>
                    <Field.Root name="apiKey" error={error} width="100%" required>
                      <Field.Label>{status.connected ? 'Replace the API key' : 'API key'}</Field.Label>
                      <TextInput type="password" autoComplete="off" value={apiKey} onChange={(event: any) => setApiKey(event.target.value)} />
                      <Field.Error />
                    </Field.Root>
                    <Flex gap={4} alignItems="center">
                      <Button type="submit" loading={busy} disabled={!apiKey.trim()}>
                        {status.connected ? 'Replace key' : 'Connect'}
                      </Button>
                      {status.connected && (
                        <Button type="button" variant="danger-light" disabled={busy} onClick={() => save({ apiKey: '' }, 'Lazybird is disconnected.')}>
                          Disconnect
                        </Button>
                      )}
                      <Link href="https://www.lazybird.app/studio/settings/developer" isExternal>Get an API key</Link>
                    </Flex>
                  </Flex>
                </form>
              )}
            </Flex>
          </Box>
          {status.connected && (
            <Box background="neutral0" hasRadius shadow="filterShadow" padding={6}>
              <Flex direction="column" alignItems="stretch" gap={4}>
                <Typography variant="delta" tag="h2">Default voice</Typography>
                <VoicePicker
                  voices={voices}
                  value={status.defaultVoiceId ?? ''}
                  onChange={(defaultVoiceId) => save({ defaultVoiceId }, 'Default voice saved.')}
                  disabled={busy}
                  hint="Chosen for editors who haven't picked a voice yet"
                />
              </Flex>
            </Box>
          )}
        </Flex>
      </Layouts.Content>
    </Page.Main>
  );
};

export default Settings;
