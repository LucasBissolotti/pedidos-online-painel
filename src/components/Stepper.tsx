import { Icon } from './Icon';

export function Stepper({
  value,
  label,
  onChange,
}: {
  value: number;
  label: string;
  onChange(value: number): void;
}) {
  return (
    <div className="stepper" role="group" aria-label={`Quantidade de ${label}`}>
      {/* aria-disabled, e não disabled: o foco do teclado não se perde no limite */}
      <button
        type="button"
        aria-label="Diminuir quantidade"
        aria-disabled={value <= 1}
        onClick={() => value > 1 && onChange(value - 1)}
      >
        <Icon name="minus" />
      </button>
      <span aria-live="polite">{value}</span>
      <button
        type="button"
        aria-label="Aumentar quantidade"
        aria-disabled={value >= 50}
        onClick={() => value < 50 && onChange(value + 1)}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}
