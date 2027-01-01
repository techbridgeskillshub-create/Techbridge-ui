import { createFileRoute } from "@tanstack/react-router";
import { Mail, MapPin, Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { EditableProfileField } from "../../../profile-field";
import { countryDisplayName } from "../../../countries";
import {
  getProfile,
  getTutorCvDownloadUrl,
  removeTutorCv,
  updateProfileAvatar,
  updateProfileField,
  uploadProfileImage,
  uploadTutorCv,
} from "@/lib/api";
import { StudentPageSkeleton } from "../../../student/src/components/student-page-skeleton";
import { useAuth } from "@/lib/auth";
import { rememberEmailChangeForLogin } from "../../../email-change-login";

export const Route = createFileRoute("/tutor/settings")({
  component: TutorSettings,
  pendingComponent: () => <StudentPageSkeleton variant="profile" />,
});

interface TutorProfileData {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  country: string;
  bio: string;
  areaOfExpertise: string;
  academicCredentials: string;
  cvUrl: string;
  id: string;
  role: string;
}

const emptyProfile: TutorProfileData = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  dateOfBirth: "",
  country: "",
  bio: "",
  areaOfExpertise: "",
  academicCredentials: "",
  cvUrl: "",
  id: "",
  role: "Tutor",
};

function TutorSettings() {
  const { user, setUser, logout } = useAuth();
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(emptyProfile);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarMessage, setAvatarMessage] = useState<string | null>(null);
  const [cvUploading, setCvUploading] = useState(false);
  const [cvError, setCvError] = useState<string | null>(null);
  const [cvMessage, setCvMessage] = useState<string | null>(null);
  const [cvDownloadUrl, setCvDownloadUrl] = useState<string | null>(null);
  const [cvDownloadError, setCvDownloadError] = useState<string | null>(null);

  const fullName = `${profile.firstName} ${profile.lastName}`.trim() || "Tutor";

  useEffect(() => {
    let active = true;
    getProfile()
      .then((data: Record<string, unknown> | null) => {
        if (!active) return;
        const cvUrl = String(data?.cv_url ?? "");
        setProfile({
          firstName: String(data?.first_name ?? ""),
          lastName: String(data?.second_name ?? ""),
          email: String(data?.email ?? ""),
          phone: String(data?.phone ?? ""),
          dateOfBirth: typeof data?.date_of_birth === "string" ? data.date_of_birth.slice(0, 10) : "",
          country: countryDisplayName(String(data?.country ?? "")),
          bio: String(data?.bio ?? ""),
          areaOfExpertise: String(data?.area_of_expertise ?? ""),
          academicCredentials: String(data?.academic_credentials ?? ""),
          cvUrl,
          id: String(data?.id ?? ""),
          role: String(data?.role ?? "Tutor"),
        });
        if (cvUrl) {
          void getTutorCvDownloadUrl()
            .then((downloadUrl) => {
              if (active) setCvDownloadUrl(downloadUrl);
            })
            .catch((cause: unknown) => {
              if (active) {
                setCvDownloadError(
                  cause instanceof Error ? cause.message : "Could not load secure CV access.",
                );
              }
            });
        } else {
          setCvDownloadUrl(null);
        }
        setAvatarUrl(typeof data?.avatar === "string" ? data.avatar : null);
      })
      .catch((error: unknown) => {
        console.error("Could not load tutor profile photo:", error);
        if (active) setAvatarError(error instanceof Error ? error.message : "Could not load the profile photo.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <StudentPageSkeleton variant="profile" />;

  async function saveField(field: string, value: string, key: keyof TutorProfileData) {
    if (field === "email" && value.toLowerCase() === profile.email.trim().toLowerCase()) return;
    const result = await updateProfileField(field, value);
    if (field === "email") {
      rememberEmailChangeForLogin(value, result.emailPending);
      await logout();
      return;
    }
    setProfile((current) => ({ ...current, [key]: value }));
    if (field === "first_name" || field === "second_name") {
      setUser(user ? {
        ...user,
        ...(field === "first_name" ? { first_name: value } : { last_name: value }),
        full_name: field === "first_name" ? `${value} ${profile.lastName}`.trim() : `${profile.firstName} ${value}`.trim(),
      } : user);
    }
  }

  async function handleAvatarUpload(file: File) {
    setAvatarUploading(true);
    setAvatarError(null);
    setAvatarMessage(null);
    try {
      const uploadedUrl = await uploadProfileImage(file);
      const avatar = await updateProfileAvatar(uploadedUrl);
      setAvatarUrl(avatar);
      setUser(user ? { ...user, avatar } : user);
      setAvatarMessage("Profile photo saved.");
    } catch (error) {
      console.error("Could not save tutor profile photo:", error);
      setAvatarError(error instanceof Error ? error.message : "Could not save the profile photo.");
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handleCvUpload(file: File) {
    setCvUploading(true);
    setCvError(null);
    setCvMessage(null);
    setCvDownloadError(null);
    try {
      const cvUrl = await uploadTutorCv(file);
      await saveField("cv_url", cvUrl, "cvUrl");
      setCvMessage("Private CV saved. Only you and administrators can access it.");
      try {
        setCvDownloadUrl(await getTutorCvDownloadUrl());
      } catch (cause) {
        setCvDownloadError(
          cause instanceof Error ? cause.message : "Could not load secure CV access.",
        );
      }
    } catch (error) {
      console.error("Could not save tutor CV:", error);
      setCvError(error instanceof Error ? error.message : "Could not save the CV.");
    } finally {
      setCvUploading(false);
    }
  }

  async function handleCvRemoval() {
    if (!window.confirm("Remove your CV? Administrators will no longer be able to access it.")) {
      return;
    }
    setCvError(null);
    setCvMessage(null);
    try {
      await removeTutorCv();
      setProfile((current) => ({ ...current, cvUrl: "" }));
      setCvDownloadUrl(null);
      setCvDownloadError(null);
      setCvMessage("CV removed.");
    } catch (error) {
      console.error("Could not remove tutor CV:", error);
      setCvError(error instanceof Error ? error.message : "Could not remove the CV.");
    }
  }

  return (
    <div className="professional-settings mx-auto min-h-[calc(100vh-4rem)] w-full max-w-[1240px] space-y-6 px-1 pb-24 sm:px-2 lg:pb-8">
      <main className="relative flex flex-col gap-5">
        <section className="settings-profile-hero overflow-hidden rounded-[20px] border border-[#dfe5e1] bg-card dark:border-[#293b30]">
          <div className="settings-profile-cover h-[72px] sm:h-24" aria-hidden="true" />
          <div className="relative px-5 pb-5 sm:px-7 sm:pb-6">
            <div className="relative z-10 -mt-12 flex flex-col items-center gap-4 text-center sm:-mt-[60px] sm:flex-row sm:items-end sm:gap-5 sm:text-left">
              <div className="settings-profile-avatar relative grid h-[92px] w-[92px] shrink-0 place-items-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-emerald-100 to-emerald-200 text-3xl font-bold text-[#0a5438] sm:h-[118px] sm:w-[118px]">
                {avatarUrl
                  ? <img src={avatarUrl} alt={`${fullName} profile`} className="absolute inset-0 h-full w-full object-cover" />
                  : `${profile.firstName[0] ?? ""}${profile.lastName[0] ?? ""}`}
              </div>

              <div className="min-w-0 flex-1 sm:pb-2">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <h1 className="text-2xl font-bold tracking-tight text-[#142019] dark:text-white">
                    {fullName}
                  </h1>
                  <span className="settings-role-badge rounded-full px-3 py-1 text-xs font-semibold">
                    {profile.role}
                  </span>
                </div>
                <div className="mt-4 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {profile.email && (
                    <a
                      href={`mailto:${profile.email}`}
                      className="settings-profile-detail min-w-0 sm:col-span-2 xl:col-span-1"
                    >
                      <span className="settings-profile-detail-icon">
                        <Mail className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="settings-profile-detail-copy">
                        <span className="settings-profile-detail-label">Email</span>
                        <span className="settings-profile-detail-value">{profile.email}</span>
                      </span>
                    </a>
                  )}
                  {profile.country && (
                    <div className="settings-profile-detail min-w-0">
                      <span className="settings-profile-detail-icon">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="settings-profile-detail-copy">
                        <span className="settings-profile-detail-label">Location</span>
                        <span className="settings-profile-detail-value">{profile.country}</span>
                      </span>
                    </div>
                  )}
                  {profile.phone && (
                    <div className="settings-profile-detail min-w-0">
                      <span className="settings-profile-detail-icon">
                        <Phone className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="settings-profile-detail-copy">
                        <span className="settings-profile-detail-label">Phone</span>
                        <span className="settings-profile-detail-value">{profile.phone}</span>
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="grid items-start gap-5 min-[1200px]:grid-cols-[1.8fr_1fr]">
          <section
            className="overflow-hidden rounded-[20px] border border-[#dfe5e1] bg-card dark:border-[#293b30]"
            aria-labelledby="personal-information-title"
          >
            <div className="border-b border-[#edf0ed] px-5 py-5 dark:border-[#293b30] sm:px-6">
              <h2 id="personal-information-title" className="text-lg font-semibold text-[#17201a] dark:text-white">
                Personal information
              </h2>
              <p className="mt-1 text-sm text-[#66736b] dark:text-[#a6b8aa]">
                Update the details shown on your tutor profile.
              </p>
            </div>
            <div className="space-y-6 p-5 sm:p-6">
              <div className="rounded-2xl border border-[#edf0ed] bg-[#fafcfb] p-4 dark:border-[#293b30] dark:bg-[#17251d]">
                <label className="settings-upload-zone flex flex-col gap-2">
                  <span className="text-sm font-semibold text-[#344239] dark:text-[#d1d5db]">Profile photo</span>
                  <span className="text-xs text-[#66736b] dark:text-[#a6b8aa]">JPG or PNG. Choose a clear, professional image.</span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={avatarUploading}
                  onChange={(event) => {
                    const input = event.currentTarget;
                    const file = input.files?.[0];
                    input.value = "";
                    if (file) void handleAvatarUpload(file);
                  }}
                  className="mt-1 w-full rounded-xl border border-[#dfe5e1] bg-white px-3 py-2.5 text-sm text-gray-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-emerald-800 dark:border-[#34493a] dark:bg-[#111b16] dark:text-foreground"
                />
                </label>
              </div>
              {avatarUploading && <p role="status" className="text-sm text-muted-foreground">Uploading profile photo...</p>}
              {avatarError && <p role="alert" className="text-sm text-destructive">{avatarError}</p>}
              {avatarMessage && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{avatarMessage}</p>}
              <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2">
                <EditableProfileField label="First Name" value={profile.firstName} onSave={(value) => saveField("first_name", value, "firstName")} />
                <EditableProfileField label="Second Name" value={profile.lastName} onSave={(value) => saveField("second_name", value, "lastName")} />
                <EditableProfileField label="Email" type="email" value={profile.email} onSave={(value) => saveField("email", value, "email")} />
                <EditableProfileField label="Phone" type="tel" value={profile.phone} onSave={(value) => saveField("phone", value, "phone")} />
                <EditableProfileField label="Date of Birth" type="date" value={profile.dateOfBirth} onSave={(value) => saveField("date_of_birth", value, "dateOfBirth")} />
                <EditableProfileField label="Country" type="country" value={profile.country} onSave={(value) => saveField("country", value, "country")} />
              </div>
              <div className="border-t border-[#e2e8e4] pt-5 dark:border-[#293b30]">
                <EditableProfileField
                  label="About you"
                  type="textarea"
                  value={profile.bio}
                  onSave={(value) => saveField("bio", value, "bio")}
                />
              </div>
            </div>
          </section>

          <aside className="flex flex-col gap-5">
            <section
              className="rounded-xl border border-gray-200 bg-card p-5 sm:p-6"
              aria-labelledby="professional-profile-title"
            >
              <h2
                id="professional-profile-title"
                className="mb-2 border-b border-gray-200 pb-4 text-lg font-medium text-foreground dark:border-border"
              >
                Professional profile
              </h2>
              <p className="mb-5 text-sm text-muted-foreground">
                These details appear on your public tutor profile and course pages.
              </p>
              <div className="space-y-5">
                <EditableProfileField
                  label="Areas of expertise"
                  type="textarea"
                  value={profile.areaOfExpertise}
                  onSave={(value) => saveField("area_of_expertise", value, "areaOfExpertise")}
                />
                <p className="-mt-4 text-xs text-muted-foreground">
                  List your specialist subjects, methods, or professional focus.
                </p>
                <EditableProfileField
                  label="Academic credentials"
                  type="textarea"
                  value={profile.academicCredentials}
                  onSave={(value) =>
                    saveField("academic_credentials", value, "academicCredentials")
                  }
                />
                <p className="-mt-4 text-xs text-muted-foreground">
                  Include qualification, awarding institution, and year where relevant.
                </p>
                <label className="settings-upload-zone flex flex-col gap-2">
                  <span className="text-sm font-semibold text-foreground">Curriculum vitae (PDF)</span>
                  <span className="text-xs text-muted-foreground">
                    PDF up to 10 MB. Your CV is private and is only accessible to you and administrators.
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    disabled={cvUploading}
                    onChange={(event) => {
                      const input = event.currentTarget;
                      const file = input.files?.[0];
                      input.value = "";
                      if (file) void handleCvUpload(file);
                    }}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-emerald-800"
                  />
                </label>
                {cvUploading && <p role="status" className="text-sm text-muted-foreground">Uploading CV...</p>}
                {cvError && <p role="alert" className="text-sm text-destructive">{cvError}</p>}
                {cvMessage && <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{cvMessage}</p>}
                {cvDownloadError && <p role="alert" className="text-sm text-destructive">{cvDownloadError}</p>}
                {profile.cvUrl && cvDownloadUrl && (
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <a
                      href={cvDownloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-primary underline underline-offset-4"
                    >
                      View current CV
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCvRemoval()}
                      className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      Remove CV
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section
              className="rounded-xl border border-gray-200 bg-card p-5 sm:p-6"
              aria-labelledby="account-status-title"
            >
              <h2
                id="account-status-title"
                className="mb-5 border-b border-gray-200 pb-4 text-lg font-medium text-foreground dark:border-border"
              >
                Account Status
              </h2>
              <dl className="flex flex-col gap-4">
                <StatusRow label="Account Type" value={profile.role} />
                <StatusRow label="Tutor ID" value={profile.id || "Not available"} last />
              </dl>
            </section>

          </aside>
        </div>
      </main>
    </div>
  );
}

function StatusRow({
  label,
  value,
  last = false,
}: {
  label: string;
  value: string;
  last?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between gap-4 pb-3 ${
        last ? "" : "border-b border-gray-200 dark:border-border"
      }`}
    >
      <dt className="text-sm font-semibold text-[#166534] dark:text-emerald-300">
        {label}
      </dt>
      <dd className="text-right text-sm font-semibold text-foreground">{value}</dd>
    </div>
  );
}

export default TutorSettings;
