import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function LoadingButton({ loading, disabled, children, ...props }: Omit<ComponentProps<typeof Button>, "asChild"> & { loading?: boolean }) {
  return (
    <Button disabled={disabled || loading} {...props}>
      {loading && <Spinner />}
      {children}
    </Button>
  );
}
