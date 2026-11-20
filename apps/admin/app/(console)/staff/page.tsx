import { listStaff, staffLevelOf } from "@sellly/database";
import { Badge, Button, Card, CardDescription, CardHeader, CardTitle, Input, Label, Select, Table, Thead, Th, Tr, Td } from "@sellly/ui";
import { requireSuperAdmin } from "@/lib/require-admin";
import { addStaffAction, removeStaffAction, setStaffLevelAction } from "@/lib/staff-actions";
import { Notice } from "../_components/notice";

/** Who can sign in to this admin app, and at what level. Super admins only: the page and every action re-check on the server. */
export default async function StaffPage({ searchParams }: { searchParams: { error?: string; done?: string } }) {
  const me = await requireSuperAdmin();
  const staff = await listStaff();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-title text-primary">Staff</h1>
        <p className="text-body text-muted">
          Only people on this list can sign in to the admin app, and only with Google. A <strong>super admin</strong> can manage this list; a{" "}
          <strong>platform admin</strong> cannot. Neither can see a store&apos;s private data without its owner&apos;s approval.
        </p>
      </div>

      <Notice
        error={searchParams.error}
        done={searchParams.done}
        messages={{ added: "Added. They can now sign in with Google using that address.", level: "Level updated.", removed: "Staff access removed." }}
      />

      <Card>
        <CardHeader className="flex-col items-start gap-1">
          <CardTitle>Add staff</CardTitle>
          <CardDescription>
            Use the exact Google address they sign in with (Gmail or any Google account). Dots and spelling must match what Google shows for the account.
          </CardDescription>
        </CardHeader>
        <form action={addStaffAction} className="grid gap-4 md:grid-cols-[1fr_1fr_12rem_auto] md:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="staff-email">Google email</Label>
            <Input id="staff-email" name="email" type="email" required autoComplete="off" spellCheck={false} placeholder="name@gmail.com" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="staff-name">Name (optional)</Label>
            <Input id="staff-name" name="name" maxLength={120} autoComplete="off" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="staff-level">Level</Label>
            <Select id="staff-level" name="level" defaultValue="PLATFORM_ADMIN">
              <option value="PLATFORM_ADMIN">Platform admin</option>
              <option value="SUPER_ADMIN">Super admin</option>
            </Select>
          </div>
          <Button type="submit">Add</Button>
        </form>
      </Card>

      <Table containerLabel="Staff">
        <Thead>
          <Tr>
            <Th>Person</Th>
            <Th>Level</Th>
            <Th>Status</Th>
            <Th>Last active</Th>
            <Th>
              <span className="sr-only">Actions</span>
            </Th>
          </Tr>
        </Thead>
        <tbody>
          {staff.map((person) => {
            const isMe = person.id === me.id;
            const level = staffLevelOf({ platformRole: "PLATFORM_ADMIN", isSuperAdmin: person.isSuperAdmin });
            return (
              <Tr key={person.id}>
                <Td>
                  <span className="block text-primary">{person.name ?? person.email}</span>
                  {person.name && <span className="block text-caption text-muted">{person.email}</span>}
                  {isMe && <span className="block text-caption text-muted">You</span>}
                </Td>
                <Td>
                  <Badge variant={level === "SUPER_ADMIN" ? "success" : "default"}>{level === "SUPER_ADMIN" ? "super admin" : "platform admin"}</Badge>
                </Td>
                <Td>
                  {person.status === "SUSPENDED" ? (
                    <Badge variant="error">suspended</Badge>
                  ) : person.authId ? (
                    <Badge variant="success">signed in before</Badge>
                  ) : (
                    <Badge variant="warning">waiting for first sign-in</Badge>
                  )}
                </Td>
                <Td className="text-caption text-muted">{person.lastActiveAt ? person.lastActiveAt.toLocaleString("en-IN") : "—"}</Td>
                <Td>
                  {isMe ? (
                    <span className="text-caption text-muted">—</span>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <form action={setStaffLevelAction.bind(null, person.id)} className="flex items-center gap-2">
                        <input type="hidden" name="level" value={level === "SUPER_ADMIN" ? "PLATFORM_ADMIN" : "SUPER_ADMIN"} />
                        <Button type="submit" size="sm" variant="secondary">
                          {level === "SUPER_ADMIN" ? "Make platform admin" : "Make super admin"}
                        </Button>
                      </form>
                      <form action={removeStaffAction.bind(null, person.id)} className="flex items-center gap-2">
                        <Input name="confirmText" required placeholder={`Type ${person.email} to remove`} aria-label={`Confirm removing ${person.email}`} autoComplete="off" />
                        <Button type="submit" size="sm" variant="destructive">
                          Remove
                        </Button>
                      </form>
                    </div>
                  )}
                </Td>
              </Tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}
