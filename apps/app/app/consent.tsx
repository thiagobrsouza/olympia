import { ConsentScreen } from '../src/features/auth/ConsentScreen';
import { AreaGate } from '../src/features/session/AreaGate';

/** Aceites do primeiro acesso pelo Google. */
export default function ConsentRoute() {
  return (
    <AreaGate area="consent">
      <ConsentScreen />
    </AreaGate>
  );
}
