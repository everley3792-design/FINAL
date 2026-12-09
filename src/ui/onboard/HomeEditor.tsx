/** Change house kind / move it after onboarding (settings → 搬家). */
import { useState } from 'preact/hooks';
import { game } from '../../game';
import type { HomeState } from '../../world/houses';
import { HouseStep, PlaceStep } from './Onboarding';

export function HomeEditor({ onClose }: { onClose: () => void }) {
  const before = { ...game.stage.home };
  const [step, setStep] = useState<'house' | 'place'>('house');
  const [home, setHome] = useState<HomeState>(before);
  const [busy, setBusy] = useState(false);
  const cancel = async () => { await game.stage.setHome(before); game.stage.setCamMode('follow'); onClose(); };
  return (
    <div class="onb">
      {step === 'house' && <HouseStep home={home} onBack={cancel} backLabel="取消" onPick={(h) => { setHome(h); setStep('place'); }} />}
      {step === 'place' && <PlaceStep home={home} busy={busy} onBack={() => setStep('house')} onDone={async (h) => {
        setBusy(true);
        await game.moveHome(h);
        game.stage.setCamMode('follow');
        onClose();
      }} />}
    </div>
  );
}
