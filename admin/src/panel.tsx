import { useEffect, useMemo, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { unstable_useContentManagerContext as useContentManagerContext, useFetchClient, useForm, useNotification, useRBAC } from '@strapi/strapi/admin';
import { Box, Button, Checkbox, Field, Flex, Link, Loader, SingleSelect, SingleSelectOption, Typography } from '@strapi/design-system';
import { messageOf, useLoad, type Status, type Voices } from './api';
import { audioFields, collect, spokenFields, type Attributes } from './text';
import { VoicePicker } from './voice-picker';

const PERMISSIONS = [{ action: 'plugin::lazybird.generate', subject: null }];
const NO_FIELD = '__library__';

const nameOf = (field: string) => field.replace(/([a-z\d])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, (first) => first.toUpperCase());

/** Remembers the editor's choices for each content type in this browser. */
const memory = {
  key: (model: string) => `lazybird:${model}`,
  load(model: string): { fields?: string[]; target?: string; voiceId?: string } {
    try {
      return JSON.parse(localStorage.getItem(this.key(model)) ?? '{}');
    } catch {
      return {};
    }
  },
  save(model: string, value: object) {
    try {
      localStorage.setItem(this.key(model), JSON.stringify(value));
    } catch {
      /* private mode: nothing to remember */
    }
  },
};

const Content = ({ model }: { model: string }) => {
  const { contentType } = useContentManagerContext() as any;
  const attributes = (contentType?.attributes ?? {}) as Attributes;
  const values = useForm('LazybirdNarration', (state: any) => state.values) as Record<string, any>;
  const setValue = useForm('LazybirdNarration', (state: any) => state.onChange) as (name: string, value: unknown) => void;
  const { post } = useFetchClient();
  const { toggleNotification } = useNotification();

  const sources = useMemo(() => spokenFields(attributes), [attributes]);
  const targets = useMemo(() => audioFields(attributes), [attributes]);
  const remembered = useMemo(() => memory.load(model), [model]);

  const [fields, setFields] = useState<string[]>(() => {
    const known = remembered.fields?.filter((name) => sources.includes(name));
    return known?.length ? known : sources;
  });
  const [target, setTarget] = useState(() =>
    remembered.target && [...targets, NO_FIELD].includes(remembered.target)
      ? remembered.target
      : (targets.find((name) => /audio|narrat|voice|listen|podcast/i.test(name)) ?? targets.find((name) => attributes[name].allowedTypes?.length === 1) ?? NO_FIELD)
  );
  const [voiceId, setVoiceId] = useState(remembered.voiceId ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ url: string; name: string }>();

  const { data: status, error: statusError } = useLoad<Status>('/status');
  const { data: voices, error: voicesError } = useLoad<Voices>(status?.connected ? '/voices' : null);

  useEffect(() => {
    if (status?.defaultVoiceId) setVoiceId((current) => current || status.defaultVoiceId!);
  }, [status]);

  const text = useMemo(() => collect(values, attributes, sources.filter((name) => fields.includes(name))), [values, attributes, sources, fields]);

  if (!status && !statusError) return <Loader small>Loading</Loader>;
  if (statusError) return <Typography textColor="danger600">{statusError}</Typography>;
  if (!status?.connected)
    return (
      <Flex direction="column" alignItems="flex-start" gap={2}>
        <Typography>Connect Lazybird to turn this entry into audio.</Typography>
        <Link tag={RouterLink} to="/settings/lazybird">Add your API key</Link>
      </Flex>
    );
  if (!sources.length) return <Typography>This content type has no text fields to read out.</Typography>;

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const title = [values.title, values.name, values.headline].find((value) => typeof value === 'string' && value.trim());
      const response: any = await post('/lazybird/generate', { text, voiceId, title });
      const file = response.data.data;
      setResult({ url: file.url, name: file.name });
      memory.save(model, { fields, target, voiceId });
      if (target === NO_FIELD) toggleNotification({ type: 'success', message: 'Narration saved in the Media Library.' });
      else {
        setValue(target, attributes[target].multiple ? [...(Array.isArray(values[target]) ? values[target] : []), file] : file);
        toggleNotification({ type: 'success', message: `Narration added to ${nameOf(target)}. Save the entry to keep it.` });
      }
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  const source = result && (/^https?:/.test(result.url) ? result.url : `${(window as any).strapi?.backendURL ?? ''}${result.url}`);

  return (
    <Flex direction="column" alignItems="stretch" gap={4} width="100%">
      <Flex direction="column" alignItems="flex-start" gap={2} tag="fieldset" style={{ border: 0, padding: 0, margin: 0 }}>
        <Typography variant="pi" fontWeight="bold" tag="legend">Read out</Typography>
        {sources.map((name) => (
          <Checkbox
            key={name}
            checked={fields.includes(name)}
            disabled={busy}
            onCheckedChange={(checked: boolean | 'indeterminate') => setFields((current) => (checked ? [...current, name] : current.filter((item) => item !== name)))}
          >
            {nameOf(name)}
          </Checkbox>
        ))}
      </Flex>

      <VoicePicker voices={voices} value={voiceId} onChange={setVoiceId} disabled={busy} />

      {targets.length > 0 && (
        <Field.Root name="lazybird-target" width="100%">
          <Field.Label>Put the audio in</Field.Label>
          <SingleSelect value={target} onChange={(value: string | number) => setTarget(String(value))} disabled={busy}>
            {targets.map((name) => (
              <SingleSelectOption key={name} value={name}>{nameOf(name)}</SingleSelectOption>
            ))}
            <SingleSelectOption value={NO_FIELD}>Media Library only</SingleSelectOption>
          </SingleSelect>
        </Field.Root>
      )}

      {(error || voicesError) && (
        <Box role="alert">
          <Typography textColor="danger600">{error || voicesError}</Typography>
        </Box>
      )}

      <Flex direction="column" alignItems="stretch" gap={1}>
        <Button type="button" onClick={generate} loading={busy} disabled={!text || !voiceId} fullWidth>
          {busy ? 'Recording…' : 'Create narration'}
        </Button>
        <Typography variant="pi" textColor="neutral600">
          {text ? `${text.length.toLocaleString()} characters, the same number of voice credits` : 'Choose at least one field with text in it'}
        </Typography>
      </Flex>

      {source && <audio controls src={source} style={{ width: '100%' }} aria-label={result?.name} />}
    </Flex>
  );
};

export const NarrationPanel = ({ model, activeTab }: { model: string; activeTab?: string | null }) => {
  const { allowedActions } = useRBAC(PERMISSIONS) as any;
  if (!allowedActions?.canGenerate || activeTab === 'published') return null;
  return { title: 'Narration', content: <Content key={model} model={model} /> };
};
