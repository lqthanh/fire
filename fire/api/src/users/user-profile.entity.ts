import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Read-only copy of a Keycloak user, refreshed from the access token when the
 * user calls the API. Lets responses show who created or changed a record.
 * Keycloak stays the source of truth: no credentials, no sign-up here.
 */
@Entity()
export class UserProfile {
  /** Keycloak `sub`: the value stored in `created_by` / `updated_by`. */
  @PrimaryColumn({ type: 'varchar', length: 255 })
  id: string;

  @Column({ type: 'varchar', length: 255 })
  username: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  displayName: string | null;

  @Column({ type: 'varchar', length: 320, nullable: true })
  email: string | null;

  @Column({ type: 'timestamptz' })
  lastSeenOn: Date;

  @CreateDateColumn({ type: 'timestamptz' })
  createdOn: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedOn: Date;
}
