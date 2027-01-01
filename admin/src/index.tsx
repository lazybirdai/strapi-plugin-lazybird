import { Microphone } from './icon';
import { NarrationPanel } from './panel';

export default {
  register(app: any) {
    app.createSettingSection({ id: 'lazybird', intlLabel: { id: 'lazybird.section', defaultMessage: 'Lazybird' } }, [
      {
        id: 'lazybird-settings',
        to: 'lazybird',
        intlLabel: { id: 'lazybird.settings', defaultMessage: 'Narration' },
        Component: () => import('./settings'),
        permissions: [{ action: 'plugin::lazybird.settings', subject: null }],
      },
    ]);
    app.registerPlugin({ id: 'lazybird', name: 'Lazybird Narration', icon: Microphone });
  },
  bootstrap(app: any) {
    app.getPlugin('content-manager')?.apis?.addEditViewSidePanel([NarrationPanel]);
  },
};
