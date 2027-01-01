import { useCallback, useEffect, useState } from 'react';
import { useFetchClient } from '@strapi/strapi/admin';

export interface Voice {
  id: string;
  displayName: string;
  description?: string;
  language?: string;
  gender?: string;
  previewUrl?: string;
}
export interface Voices {
  mine: Voice[];
  library: Voice[];
}
export interface Status {
  connected: boolean;
  fromEnv: boolean;
  defaultVoiceId: string | null;
}

export const messageOf = (error: any): string =>
  error?.response?.data?.error?.message ?? error?.data?.error?.message ?? error?.message ?? 'Something went wrong. Try again.';

/** Loads `path` from the plugin's own routes. Pass null to wait. */
export const useLoad = <T,>(path: string | null) => {
  const { get } = useFetchClient();
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    setError('');
    get(`/lazybird${path}`)
      .then((response: any) => live && setData(response.data.data))
      .catch((reason: any) => live && setError(messageOf(reason)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, turn]);
  return { data, error, reload: useCallback(() => setTurn((value) => value + 1), []) };
};
