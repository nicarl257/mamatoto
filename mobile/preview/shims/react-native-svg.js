// Browser-preview-only stand-in for react-native-svg. The real package
// pulls in Fabric/TurboModule registration unconditionally even in its web
// build, which react-native-web has no equivalent for. The shipped app
// still uses the real react-native-svg on Android/iOS - this only affects
// `npm run preview:web`. Add exports here as screens need more primitives.
import React from 'react';

export default function Svg({ width, height, viewBox, style, children, ...rest }) {
  return (
    <svg width={width} height={height} viewBox={viewBox} style={style} {...rest}>
      {children}
    </svg>
  );
}

export function Path({ d, fill, ...rest }) {
  return <path d={d} fill={fill} {...rest} />;
}
