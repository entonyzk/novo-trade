import { Activity, Database, FlaskConical, WifiOff } from 'lucide-react';
import type { DataStatus } from '../shared/types';
import { useTerminal } from '../contexts/TerminalContext';

export function EnvironmentIndicator({ status }: { status: DataStatus }) {
  const { t } = useTerminal();

  const config: Record<
    DataStatus,
    { label: string; colorClass: string; Icon: typeof Activity }
  > = {
    REAL_LIVE: {
      label: t.envIndicators.REAL_LIVE,
      colorClass: 'text-[#22C55E]',
      Icon: Activity,
    },
    REAL_HISTORICAL: {
      label: t.envIndicators.REAL_HISTORICAL,
      colorClass: 'text-[#C8A24A]',
      Icon: Database,
    },
    SIMULATED: {
      label: t.envIndicators.SIMULATED,
      colorClass: 'text-[#F59E0B]',
      Icon: FlaskConical,
    },
    UNAVAILABLE: {
      label: t.envIndicators.UNAVAILABLE,
      colorClass: 'text-[#EF4444]',
      Icon: WifiOff,
    },
  };

  const item = config[status];
  const Icon = item.Icon;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${item.colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{item.label}</span>
    </span>
  );
}
