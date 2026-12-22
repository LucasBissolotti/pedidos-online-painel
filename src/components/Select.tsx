/**
 * Select sem a seta do sistema. No cabeçalho, `hint` escreve ao lado do valor o que o toque faz;
 * nos formulários, o rótulo já diz que é uma escolha.
 */
export function Select({ hint, ref, ...props }: React.ComponentPropsWithRef<'select'> & { hint?: string }) {
  return (
    <span className="select">
      <select ref={ref} {...props} />
      {hint && (
        <span className="select-hint" aria-hidden="true">
          {hint}
        </span>
      )}
    </span>
  );
}
