/**
 * Annie sitting, from the same sprite sheet the phone app uses (web/public/annie_roam.png: cells of 168x124,
 * row 1 is four sitting frames). Scaled by a whole number so her pixels stay square.
 */
export function PixelAnnie({ scale = 2 }: { scale?: number }) {
  const k = Math.max(1, Math.round(scale));
  return (
    <div
      role="img"
      aria-label="Annie"
      className="pixel-annie"
      style={
        {
          width: 64 * k,
          height: 70 * k,
          backgroundSize: `${2016 * k}px ${1984 * k}px`,
          "--from": `${-46 * k}px ${-152 * k}px`,
          "--to": `${-(46 + 4 * 168) * k}px ${-152 * k}px`,
        } as React.CSSProperties
      }
    />
  );
}
