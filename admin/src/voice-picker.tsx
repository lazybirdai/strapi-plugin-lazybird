import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Combobox, ComboboxOption, Field, Flex, IconButton, Typography } from '@strapi/design-system';
import { Play, Stop } from '@strapi/icons';
import type { Voice, Voices } from './api';

const languageName = (locale?: string) => {
  if (!locale) return '';
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) ?? locale;
  } catch {
    return locale;
  }
};

const details = (voice: Voice) => [languageName(voice.language), voice.description].filter(Boolean).join(' · ');
const label = (voice: Voice) => [voice.displayName, details(voice)].filter(Boolean).join(' · ');

export const VoicePicker = ({ voices, value, onChange, disabled, hint }: { voices?: Voices; value: string; onChange: (id: string) => void; disabled?: boolean; hint?: string }) => {
  const options = useMemo(() => [...(voices?.mine ?? []), ...(voices?.library ?? [])], [voices]);
  const selected = options.find((voice) => voice.id === value);
  const audio = useRef<HTMLAudioElement>();
  const [choosing, setChoosing] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    audio.current?.pause();
    setPlaying(false);
    return () => audio.current?.pause();
  }, [value]);

  const toggle = () => {
    if (playing) {
      audio.current?.pause();
      setPlaying(false);
      return;
    }
    if (!selected?.previewUrl) return;
    audio.current = new Audio(selected.previewUrl);
    audio.current.onended = () => setPlaying(false);
    audio.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };

  const choose = (id: string) => {
    setChoosing(false);
    onChange(id);
  };

  return (
    <Field.Root name="lazybird-voice" hint={hint} width="100%">
      <Field.Label>Voice</Field.Label>
      {selected && !choosing ? (
        <Flex gap={2} alignItems="center" width="100%">
          <Box flex="1" minWidth={0}>
            <Typography fontWeight="semiBold" tag="p">{selected.displayName}</Typography>
            <Typography variant="pi" textColor="neutral600" tag="p">{details(selected)}</Typography>
          </Box>
          {selected.previewUrl && (
            <IconButton label={playing ? 'Stop the sample' : 'Hear a sample'} onClick={toggle} type="button">
              {playing ? <Stop /> : <Play />}
            </IconButton>
          )}
          <Button type="button" variant="tertiary" disabled={disabled} onClick={() => setChoosing(true)} aria-label={`Change voice, now ${selected.displayName}`}>
            Change
          </Button>
        </Flex>
      ) : (
        <Combobox
          value=""
          onChange={(next?: string | number) => next && choose(String(next))}
          disabled={disabled || !voices}
          placeholder={voices ? 'Name or language' : 'Loading voices…'}
          autocomplete={{ type: 'list', filter: 'contains' }}
        >
          {options.map((voice) => (
            <ComboboxOption key={voice.id} value={voice.id} textValue={label(voice)}>
              {/* One line each: the list assumes rows of equal height. */}
              <Typography ellipsis title={label(voice)} style={{ display: 'block', width: 0, minWidth: '100%' }}>{label(voice)}</Typography>
            </ComboboxOption>
          ))}
        </Combobox>
      )}
      <Field.Hint />
    </Field.Root>
  );
};
