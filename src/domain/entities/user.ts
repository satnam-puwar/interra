export interface UserProps {
  name: string;
}

export class User implements UserProps {
  id: string;
  name: string;

  constructor(props: UserProps) {
    this.id = crypto.randomUUID();
    this.name = props.name;
  }
}