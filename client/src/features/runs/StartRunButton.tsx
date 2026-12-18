export interface StartRunButtonProps {
  projectId: string;
  testCaseId: string;
  stepCount: number;
}

export function StartRunButton(_props: StartRunButtonProps) {
  return <Button disabled>Start run</Button>;
}
import { Button } from '../../components/ui/Button';
