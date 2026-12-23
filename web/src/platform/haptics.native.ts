/** iOS haptics. Fire-and-forget: a failure is logged and never affects the app. */
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

function run(p: Promise<void>): void {
  p.catch((err) => console.error('haptics:', err));
}

export function tap(): void {
  run(Haptics.impact({ style: ImpactStyle.Light }));
}

export function success(): void {
  run(Haptics.notification({ type: NotificationType.Success }));
}

export function warn(): void {
  run(Haptics.notification({ type: NotificationType.Warning }));
}
