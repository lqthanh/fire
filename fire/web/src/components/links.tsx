import {
  Anchor,
  Button,
  type AnchorProps,
  type ButtonProps,
} from '@mantine/core';
import { createLink } from '@tanstack/react-router';
import type { ComponentPropsWithRef } from 'react';

/**
 * Mantine components as type-safe router links: `to` and `params` are
 * checked against the route tree (`component={Link}` would lose that).
 */
export const AnchorLink = createLink(function MantineAnchor(
  props: AnchorProps & ComponentPropsWithRef<'a'>,
) {
  return <Anchor component="a" {...props} />;
});

export const ButtonLink = createLink(function MantineButtonLink(
  props: ButtonProps & ComponentPropsWithRef<'a'>,
) {
  return <Button component="a" {...props} />;
});
