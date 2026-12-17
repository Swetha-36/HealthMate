import React from 'react';
import PrimaryButton from './PrimaryButton';
import SecondaryButton from './SecondaryButton';

export default function Button({ variant = 'primary', ...props }) {
  if (variant === 'primary' || variant === 'danger') {
    return <PrimaryButton danger={variant === 'danger'} {...props} />;
  }
  if (variant === 'secondary') {
    return <SecondaryButton {...props} />;
  }
  return <SecondaryButton variant={variant} {...props} />;
}
