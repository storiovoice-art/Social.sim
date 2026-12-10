/** Funkel – Spendenaufrufe (Ausbau folgt mit den Spendenaufrufen) */
import type { ScreenProps } from '../../../ui/appRegistry';
import { Empty, Header } from '../../../ui/components/ui';
import { go, useFunkel } from './common';

export function DonationScreen({ route }: ScreenProps) {
  const { d } = useFunkel();
  const don = d.donations.find((x) => x.id === route.params?.id);
  return (
    <div class="app-screen fk">
      <Header title="Spendenaufruf" onBack={go.back} variant="hell" />
      {!don && <Empty icon="gift" title="Spendenaufruf nicht gefunden" />}
    </div>
  );
}
