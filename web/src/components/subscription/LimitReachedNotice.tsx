import { Dialog, DialogContent, Button } from '../../ui';

// REQ-SUB-5: shown when a user tries to save a NEW diagram while already holding
// their plan's maximum. That diagram is not saved (not even locally); editing is
// not blocked, and diagrams the user already owns keep saving. Presentational only.
export interface LimitReachedNoticeProps {
  open: boolean;
  onOpenChange(o: boolean): void;
  limit: number;
  onUpgrade(): void;
}

export function LimitReachedNotice({
  open,
  onOpenChange,
  limit,
  onUpgrade,
}: LimitReachedNoticeProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Diagram limit reached"
        description={`Your plan holds up to ${limit} diagrams. This new diagram is not saved.`}
      >
        <div data-testid="limit-notice" className="flex flex-col gap-3">
          <p className="text-[13px] text-ondark-muted">
            Upgrade, or delete a diagram you no longer need, then save again.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              surface="dark"
              data-testid="limit-dismiss"
              onClick={() => onOpenChange(false)}
            >
              Not now
            </Button>
            <Button
              variant="primary"
              surface="dark"
              data-testid="limit-upgrade"
              onClick={onUpgrade}
            >
              Upgrade
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
