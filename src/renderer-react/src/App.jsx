import { useEffect, useMemo, useState } from "react";
import { AlertCircle, Bot, Play, Pause, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

function statePillVariant(state) {
  if (state === "InProgress") return "default";
  if (state.startsWith("Paused")) return "warning";
  if (state.startsWith("Submitted")) return "success";
  return "outline";
}

async function invoke(name, payload) {
  const result = await window.careerAgent.invoke(name, payload);
  if (!result.ok) {
    throw new Error(result.error || "Request failed");
  }
  return result.data;
}

export default function App() {
  const [snapshot, setSnapshot] = useState(null);
  const [jobUrl, setJobUrl] = useState("");
  const [metadata, setMetadata] = useState(null);
  const [selectedProfileId, setSelectedProfileId] = useState("");
  const [reading, setReading] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [error, setError] = useState("");

  const [profileName, setProfileName] = useState("");
  const [creatingProfile, setCreatingProfile] = useState(false);

  useEffect(() => {
    let unsubState;

    invoke("getState", {}).then((data) => {
      setSnapshot(data);
      setSelectedProfileId((current) => current || data.profiles?.[0]?.profileId || "");
    }).catch((err) => setError(err.message));

    unsubState = window.careerAgent.subscribe("stateUpdated", (data) => {
      setSnapshot(data);
      setSelectedProfileId((current) => current || data.profiles?.[0]?.profileId || "");
    });

    return () => {
      if (unsubState) {
        unsubState();
      }
    };
  }, []);

  const activeProfileName = useMemo(() => (
    snapshot?.profiles?.find((p) => p.profileId === selectedProfileId)?.name || ""
  ), [snapshot, selectedProfileId]);

  async function handleReadLink() {
    setReading(true);
    setError("");

    try {
      const data = await invoke("extractApplication", { jobUrl });
      setMetadata(data);
      if (!selectedProfileId && snapshot?.profiles?.length) {
        setSelectedProfileId(snapshot.profiles[0].profileId);
      }
    } catch (err) {
      setError(err.message);
      setMetadata(null);
    } finally {
      setReading(false);
    }
  }

  async function handleQueueApplication() {
    if (!metadata) {
      setError("Read the job link first.");
      return;
    }

    if (!selectedProfileId) {
      setError("Select a profile to apply with.");
      return;
    }

    setQueueing(true);
    setError("");

    try {
      await invoke("addApplication", {
        jobUrl: metadata.jobUrl,
        company: metadata.company,
        role: metadata.role,
        jobDescription: metadata.jobDescription,
        assignedProfileId: selectedProfileId
      });

      setJobUrl("");
      setMetadata(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setQueueing(false);
    }
  }

  async function handleCreateProfile() {
    if (!profileName.trim()) {
      setError("Profile name is required.");
      return;
    }

    setCreatingProfile(true);
    setError("");

    try {
      const profile = await invoke("createProfile", {
        name: profileName.trim(),
        bioText: "",
        resumeText: "",
        portfolioLinks: []
      });
      setProfileName("");
      setSelectedProfileId(profile.profileId);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreatingProfile(false);
    }
  }

  async function handleStart(applicationId) {
    try {
      await invoke("startApplication", { applicationId });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handlePause(applicationId) {
    try {
      await invoke("pauseApplication", { applicationId });
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleResume(applicationId) {
    try {
      await invoke("resumeApplication", { applicationId });
    } catch (err) {
      setError(err.message);
    }
  }

  if (!snapshot) {
    return <div className="min-h-screen bg-background p-10 text-foreground">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto grid max-w-7xl gap-6 p-6 lg:grid-cols-[1fr_380px]">
        <section className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Plus className="h-5 w-5 text-primary" />
                Add Application (URL-first)
              </CardTitle>
              <CardDescription>
                Paste only a job application link. The app reads company and job details, then you choose the profile used to apply.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="job-url">Application link</Label>
                <div className="flex gap-2">
                  <Input
                    id="job-url"
                    value={jobUrl}
                    onChange={(event) => setJobUrl(event.target.value)}
                    placeholder="https://boards.greenhouse.io/..."
                  />
                  <Button onClick={handleReadLink} disabled={!jobUrl || reading}>
                    {reading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                    Read Job
                  </Button>
                </div>
              </div>

              {metadata && (
                <div className="space-y-4 rounded-md border border-border bg-card/60 p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label>Company</Label>
                      <Input value={metadata.company || ""} readOnly />
                    </div>
                    <div>
                      <Label>Role</Label>
                      <Input value={metadata.role || ""} readOnly />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label>Detected description</Label>
                    <Textarea value={metadata.jobDescription || "No description detected from page metadata."} readOnly className="min-h-[130px]" />
                  </div>

                  <div className="space-y-2">
                    <Label>Profile for this application</Label>
                    <Select value={selectedProfileId} onValueChange={setSelectedProfileId} disabled={snapshot.profiles.length === 0}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a profile" />
                      </SelectTrigger>
                      <SelectContent>
                        {snapshot.profiles.map((profile) => (
                          <SelectItem key={profile.profileId} value={profile.profileId}>{profile.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {metadata.warnings?.length > 0 && (
                    <div className="rounded-md border border-warning/40 bg-warning/15 p-3 text-sm text-warning-foreground">
                      <div className="mb-1 font-medium">Metadata warnings</div>
                      <ul className="list-disc space-y-1 pl-5">
                        {metadata.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                      </ul>
                    </div>
                  )}

                  <Button variant="success" onClick={handleQueueApplication} disabled={queueing || !selectedProfileId}>
                    {queueing ? <RefreshCw className="h-4 w-4 animate-spin" /> : null}
                    Add To Queue{activeProfileName ? ` (${activeProfileName})` : ""}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Application Queue</CardTitle>
              <CardDescription>Only one automation run can be active at a time.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {snapshot.applications.length === 0 && (
                <div className="rounded-md border border-dashed border-border p-6 text-sm text-muted-foreground">
                  No applications queued yet.
                </div>
              )}

              {snapshot.applications.map((application) => (
                <div key={application.applicationId} className="flex flex-col gap-3 rounded-md border border-border p-4 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{application.company} - {application.role}</p>
                      <Badge variant={statePillVariant(application.state)}>{application.state}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {application.atsType} | Match {application.matchScore || 0}%
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {application.state === "Queued" || application.state === "Failed_Recoverable" ? (
                      <Button size="sm" onClick={() => handleStart(application.applicationId)}>
                        <Play className="h-4 w-4" />
                        Start
                      </Button>
                    ) : null}
                    {application.state === "InProgress" ? (
                      <Button size="sm" variant="warning" onClick={() => handlePause(application.applicationId)}>
                        <Pause className="h-4 w-4" />
                        Pause
                      </Button>
                    ) : null}
                    {(application.state === "Paused_User" || application.state === "Paused_System") ? (
                      <Button size="sm" variant="secondary" onClick={() => handleResume(application.applicationId)}>
                        Resume
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </section>

        <aside className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Profiles</CardTitle>
              <CardDescription>Create/select a profile for each application.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-2">
                <Input value={profileName} onChange={(event) => setProfileName(event.target.value)} placeholder="e.g., Product Leader" />
                <Button variant="outline" onClick={handleCreateProfile} disabled={creatingProfile}>
                  {creatingProfile ? <RefreshCw className="h-4 w-4 animate-spin" /> : "Add"}
                </Button>
              </div>

              <Separator />

              <div className="space-y-2">
                {snapshot.profiles.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No profiles yet.</p>
                ) : snapshot.profiles.map((profile) => (
                  <div
                    key={profile.profileId}
                    className={`rounded-md border p-3 text-sm ${profile.profileId === selectedProfileId ? "border-primary bg-primary/5" : "border-border"}`}
                  >
                    <div className="font-medium">{profile.name}</div>
                    <div className="text-xs text-muted-foreground">{profile.tonePreference}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Guardrails</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>Preview-before-submit remains enabled by default.</p>
              <p>No credential storage. No silent submissions.</p>
              <p>Daily cap: {snapshot.derived.submittedToday}/{snapshot.derived.dailyCap}</p>
            </CardContent>
          </Card>

          {error ? (
            <div className="rounded-md border border-warning/40 bg-warning/15 p-3 text-sm text-warning-foreground">
              <div className="mb-1 flex items-center gap-1 font-medium"><AlertCircle className="h-4 w-4" />Action needed</div>
              <div>{error}</div>
            </div>
          ) : null}
        </aside>
      </main>
    </div>
  );
}
