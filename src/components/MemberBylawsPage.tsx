import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';

import {
  downloadMemberBylawsPdf,
  uploadMemberBylawsPdf,
} from '@/lib/memberBylawsStorage';

interface MemberBylawsPageProps {
  onBack: () => void;
  canManage: boolean;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'An unexpected error occurred while handling the By-Laws document.';
}

function MemberBylawsPage({
  onBack,
  canManage,
}: MemberBylawsPageProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;
    let objectUrl: string | null = null;

    setIsLoading(true);
    setLoadError(null);
    setPdfUrl(null);

    void downloadMemberBylawsPdf()
      .then((blob) => {
        if (!isActive) {
          return;
        }

        objectUrl = URL.createObjectURL(blob);
        setPdfUrl(objectUrl);
      })
      .catch((error: unknown) => {
        if (isActive) {
          setLoadError(getErrorMessage(error));
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [loadAttempt]);

  function handleDownload(): void {
    if (!pdfUrl) {
      return;
    }

    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = 'USC-Alpha-By-Laws.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  async function handleUpload(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    if (!canManage || !selectedFile || isUploading) {
      return;
    }

    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(null);

    try {
      await uploadMemberBylawsPdf(selectedFile);

      setSelectedFile(null);
      setFileInputKey((key) => key + 1);
      setUploadSuccess('The USC Alpha By-Laws PDF was uploaded successfully.');

      setLoadAttempt((attempt) => attempt + 1);
    } catch (error: unknown) {
      setUploadError(getErrorMessage(error));
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="member-bylaws-section" aria-labelledby="member-bylaws-title">
      <div className="member-bylaws-shell">
        <button
          type="button"
          className="member-profile-back"
          onClick={onBack}
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to Community
        </button>

        <header className="member-profile-header member-bylaws-header">
          <p className="member-profile-kicker">USC Alpha · Private Member Reference</p>
          <h1 id="member-bylaws-title">USC Alpha By-Laws</h1>
          <p>
            The official By-Laws document is available here for authorized
            USC Alpha members to read and keep for reference.
          </p>
        </header>

        <div className="member-bylaws-document-card">
          <div className="member-bylaws-document-heading">
            <div className="member-bylaws-document-icon" aria-hidden="true">
              <BookOpen size={23} strokeWidth={1.7} />
            </div>

            <div className="member-bylaws-document-copy">
              <p className="member-profile-card-kicker">Member Document</p>
              <h2>USC Alpha By-Laws</h2>
              <p>
                Private document · PDF format · Available to authorized members
              </p>
            </div>

            <span className="member-bylaws-private-label">
              <ShieldCheck size={13} aria-hidden="true" />
              Private
            </span>
          </div>

          <div className="member-bylaws-document-actions">
            <button
              type="button"
              className="member-profile-secondary-button"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              disabled={isLoading}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Refresh document
            </button>

            <button
              type="button"
              className="member-profile-save-button"
              onClick={handleDownload}
              disabled={!pdfUrl || isLoading}
            >
              <Download size={15} aria-hidden="true" />
              Download PDF
            </button>
          </div>

          {isLoading && (
            <div className="member-bylaws-reader-status" role="status" aria-live="polite">
              <Loader2 className="member-profile-spinner" size={22} aria-hidden="true" />
              Loading the By-Laws document...
            </div>
          )}

          {!isLoading && loadError && (
            <div className="member-profile-error" role="alert">
              <div>
                <strong>The By-Laws document is unavailable.</strong>
                <p>
                  It may not have been uploaded yet, or access could not be
                  verified. Please contact an authorized administrator.
                </p>
                <p>{loadError}</p>
              </div>
              <button
                type="button"
                className="member-profile-secondary-button"
                onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              >
                <RefreshCw size={14} aria-hidden="true" />
                Try again
              </button>
            </div>
          )}

          {pdfUrl && !isLoading && (
            <div className="member-bylaws-reader">
              <iframe
                className="member-bylaws-pdf-frame"
                src={pdfUrl}
                title="USC Alpha By-Laws PDF reader"
              />
            </div>
          )}
        </div>

        {canManage && (
          <section className="member-bylaws-admin-card" aria-labelledby="member-bylaws-admin-title">
            <div className="member-profile-card-heading">
              <div>
                <p className="member-profile-card-kicker">Authorized Management</p>
                <h2 id="member-bylaws-admin-title">Upload or Replace By-Laws</h2>
                <p>
                  Admin #1 and Admin #2 may upload the first document or replace
                  the current PDF. Members can only view and download it.
                </p>
              </div>
              <ShieldCheck size={21} aria-hidden="true" />
            </div>

            <form className="member-bylaws-upload-form" onSubmit={(event) => void handleUpload(event)}>
              <label className="member-bylaws-file-label">
                <FileText size={16} aria-hidden="true" />
                <span>{selectedFile ? 'Change selected PDF' : 'Choose By-Laws PDF'}</span>
                <input
                  key={fileInputKey}
                  type="file"
                  accept="application/pdf,.pdf"
                  disabled={isUploading}
                  onChange={(event) => {
                    setSelectedFile(event.currentTarget.files?.[0] ?? null);
                    setUploadError(null);
                    setUploadSuccess(null);
                  }}
                />
              </label>

              <p className="member-bylaws-file-note">
                PDF only · Maximum 50 MB. Replacing the document updates the
                existing By-Laws file; no delete option is provided.
              </p>

              {selectedFile && (
                <div className="member-bylaws-selected-file">
                  <FileText size={15} aria-hidden="true" />
                  <span>{selectedFile.name}</span>
                  <span>{(selectedFile.size / (1024 * 1024)).toFixed(2)} MB</span>
                </div>
              )}

              {uploadError && (
                <p className="member-profile-inline-error" role="alert">
                  {uploadError}
                </p>
              )}

              {uploadSuccess && (
                <p className="member-profile-success" role="status">
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {uploadSuccess}
                </p>
              )}

              <div className="member-bylaws-upload-actions">
                <button
                  type="submit"
                  className="member-profile-save-button"
                  disabled={!selectedFile || isUploading}
                  aria-busy={isUploading}
                >
                  {isUploading ? (
                    <RefreshCw size={14} className="member-profile-spinner" aria-hidden="true" />
                  ) : (
                    <Upload size={14} aria-hidden="true" />
                  )}
                  {isUploading ? 'Uploading...' : 'Upload / Replace By-Laws'}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>
    </section>
  );
}

export default MemberBylawsPage;