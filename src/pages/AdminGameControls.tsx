import { useEffect, useState } from "react";
import type { FC } from "react";
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  Divider,
} from "@mui/material";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db, functions as firebaseFunctions } from "../firebase";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import StopIcon from "@mui/icons-material/Stop";
import WarningIcon from "@mui/icons-material/Warning";
import SettingsIcon from "@mui/icons-material/Settings";
import { FileUpload } from "../components/FileUpload";

interface ManualGroup {
  id: string;
  name: string;
  completedStations?: string[];
  completedSideQuests?: string[];
  stageOneCompletedStations?: string[];
  stageOneCompletedSideQuests?: string[];
}

interface ManualStation {
  id: string;
  name: string;
  type: "manned" | "unmanned" | "ending_location";
  description?: string;
  minPoints?: number;
  maxPoints?: number;
  points?: number;
  hasSecondStage?: boolean;
  secondDescription?: string;
}

interface ManualSideQuest {
  id: string;
  name: string;
  description?: string;
  points: number;
  submissionType: "none" | "photo" | "video";
  secondSubmissionType?: "none" | "photo" | "video";
  hasSecondStage?: boolean;
  secondDescription?: string;
  isSmManaged?: boolean;
}

type ManualCompletionType =
  | "SIDE_QUEST"
  | "MANNED_STATION"
  | "UNMANNED_STATION"
  | "";

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-_]/g, "");

export const AdminGameControls: FC = () => {
  const [gameStatus, setGameStatus] = useState<"RUNNING" | "STOPPED" | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirm, setResetConfirm] = useState("");
  const [closeStationsOpen, setCloseStationsOpen] = useState(false);
  const [manualGroups, setManualGroups] = useState<ManualGroup[] | null>(null);
  const [manualStations, setManualStations] = useState<ManualStation[] | null>(
    null
  );
  const [manualSideQuests, setManualSideQuests] = useState<
    ManualSideQuest[] | null
  >(null);
  const [manualDataError, setManualDataError] = useState<string | null>(null);
  const [manualGroupId, setManualGroupId] = useState("");
  const [manualType, setManualType] = useState<ManualCompletionType>("");
  const [manualSourceId, setManualSourceId] = useState("");
  const [manualPoints, setManualPoints] = useState("");
  const [manualNote, setManualNote] = useState("");
  const [manualSubmissionUrls, setManualSubmissionUrls] = useState<string[]>(
    []
  );
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "game", "config"), (docSnap) => {
      if (docSnap.exists()) setGameStatus(docSnap.data().status);
      else setGameStatus("STOPPED");
      setLoading(false);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const handleDataError = (error: Error) => {
      setManualDataError(error.message);
    };
    const unsubGroups = onSnapshot(
      query(collection(db, "groups"), orderBy("name")),
      (snapshot) =>
        setManualGroups(
          snapshot.docs.map(
            (group) => ({ id: group.id, ...group.data() } as ManualGroup)
          )
        ),
      handleDataError
    );
    const unsubStations = onSnapshot(
      query(collection(db, "stations"), orderBy("name")),
      (snapshot) =>
        setManualStations(
          snapshot.docs.map(
            (station) =>
              ({ id: station.id, ...station.data() } as ManualStation)
          )
        ),
      handleDataError
    );
    const unsubSideQuests = onSnapshot(
      query(collection(db, "sideQuests"), orderBy("name")),
      (snapshot) =>
        setManualSideQuests(
          snapshot.docs.map(
            (quest) => ({ id: quest.id, ...quest.data() } as ManualSideQuest)
          )
        ),
      handleDataError
    );
    return () => {
      unsubGroups();
      unsubStations();
      unsubSideQuests();
    };
  }, []);

  const selectedManualGroup = manualGroups?.find(
    (group) => group.id === manualGroupId
  );
  const manualSources =
    manualType === "SIDE_QUEST"
      ? manualSideQuests || []
      : (manualStations || []).filter(
          (station) =>
            (manualType === "MANNED_STATION" &&
              station.type === "manned") ||
            (manualType === "UNMANNED_STATION" &&
              station.type === "unmanned")
        );
  const selectedManualSource = manualSources.find(
    (source) => source.id === manualSourceId
  );
  const isManualStageOne =
    !!selectedManualSource?.hasSecondStage &&
    (manualType === "SIDE_QUEST"
      ? !selectedManualGroup?.stageOneCompletedSideQuests?.includes(
          manualSourceId
        )
      : manualType === "UNMANNED_STATION"
      ? !selectedManualGroup?.stageOneCompletedStations?.includes(
          manualSourceId
        )
      : false);
  const currentQuestSubmissionType =
    manualType === "SIDE_QUEST" && selectedManualSource
      ? isManualStageOne
        ? (selectedManualSource as ManualSideQuest).submissionType
        : (selectedManualSource as ManualSideQuest).secondSubmissionType ||
          (selectedManualSource as ManualSideQuest).submissionType
      : "none";
  const selectedManualDescription = selectedManualSource
    ? manualType === "SIDE_QUEST"
      ? isManualStageOne
        ? (selectedManualSource as ManualSideQuest).description
        : (selectedManualSource as ManualSideQuest).secondDescription ||
          (selectedManualSource as ManualSideQuest).description
      : isManualStageOne
      ? (selectedManualSource as ManualStation).description
      : (selectedManualSource as ManualStation).secondDescription ||
        (selectedManualSource as ManualStation).description
    : undefined;
  const manualUploadPath =
    selectedManualGroup && selectedManualSource
      ? `submissions/${slugify(selectedManualGroup.name) || selectedManualGroup.id}/${slugify(selectedManualSource.name) || selectedManualSource.id}/`
      : "";

  const handleManualCompletion = async () => {
    if (!selectedManualGroup || !selectedManualSource || !manualType) return;

    const requiresPoints =
      manualType === "MANNED_STATION" ||
      (manualType === "SIDE_QUEST" &&
        (selectedManualSource as ManualSideQuest).isSmManaged);
    if (
      requiresPoints &&
      (!manualPoints.trim() ||
        !Number.isFinite(Number(manualPoints)) ||
        Number(manualPoints) < 0)
    ) {
      setManualError("Enter a valid non-negative points value.");
      return;
    }
    if (
      manualType === "SIDE_QUEST" &&
      currentQuestSubmissionType !== "none" &&
      manualSubmissionUrls.length === 0
    ) {
      setManualError("Upload at least one file for this side quest stage.");
      return;
    }
    if (
      manualType === "UNMANNED_STATION" &&
      !manualNote.trim() &&
      manualSubmissionUrls.length === 0
    ) {
      setManualError("Provide a text answer or upload at least one file.");
      return;
    }

    setManualSubmitting(true);
    setManualError(null);
    setManualSuccess(null);
    try {
      const submitScore = httpsCallable(firebaseFunctions, "submitScore");
      const result = await submitScore({
        groupId: selectedManualGroup.id,
        type: manualType === "SIDE_QUEST" ? "SIDE_QUEST" : "STATION",
        id: selectedManualSource.id,
        ...(requiresPoints ? { points: Number(manualPoints) } : {}),
        submissionUrl:
          manualSubmissionUrls.length > 0 ? manualSubmissionUrls : null,
        textAnswer: manualNote.trim() || null,
      });
      const response = result.data as { message?: string };
      setManualSuccess(
        `${selectedManualSource.name} for ${selectedManualGroup.name}: ${
          response.message || "Completion submitted."
        }`
      );
      setManualPoints("");
      setManualNote("");
      setManualSubmissionUrls([]);
    } catch (error) {
      setManualError(
        error instanceof Error ? error.message : "Failed to submit completion."
      );
    } finally {
      setManualSubmitting(false);
    }
  };

  const handleToggleStatus = async (newStatus: "RUNNING" | "STOPPED") => {
    setActionLoading(true);
    try {
      const fn = httpsCallable(
        getFunctions(undefined, "asia-southeast1"),
        "toggleGameStatus"
      );
      await fn({ status: newStatus });
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleResetGame = async () => {
    if (resetConfirm !== "RESET") return;
    setActionLoading(true);
    try {
      const fn = httpsCallable(
        getFunctions(undefined, "asia-southeast1"),
        "resetGame"
      );
      await fn();
      setResetOpen(false);
      setResetConfirm("");
      alert("Game has been reset.");
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCloseStations = async () => {
    setActionLoading(true);
    try {
      const stationsSnapshot = await getDocs(collection(db, "stations"));
      const stationsToClose = stationsSnapshot.docs.filter(
        (station) =>
          station.data().type !== "ending_location" &&
          station.data().status !== "CLOSED_PERMANENTLY"
      );
      const alreadyClosedCount = stationsSnapshot.docs.filter(
        (station) =>
          station.data().type !== "ending_location" &&
          station.data().status === "CLOSED_PERMANENTLY"
      ).length;
      const updateStatus = httpsCallable(
        getFunctions(undefined, "asia-southeast1"),
        "updateStationStatus"
      );
      let closedCount = 0;
      const failures: string[] = [];

      for (const station of stationsToClose) {
        try {
          await updateStatus({
            stationId: station.id,
            newStatus: "CLOSED_PERMANENTLY",
          });
          closedCount += 1;
        } catch (error) {
          const stationName = station.data().name || station.id;
          const message =
            error instanceof Error ? error.message : "Unknown error";
          failures.push(`${stationName}: ${message}`);
        }
      }

      setCloseStationsOpen(false);
      if (failures.length > 0) {
        alert(
          `Closed ${closedCount} station(s); ${alreadyClosedCount} were already closed. ${failures.length} station(s) failed:\n${failures.join("\n")}`
        );
      } else {
        alert(
          `Closed ${closedCount} station(s); ${alreadyClosedCount} were already closed. Ending-location stations were not changed.`
        );
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      alert(`Error closing stations: ${message}`);
    } finally {
      setActionLoading(false);
    }
  };

  if (loading)
    return (
      <Box sx={{ display: "flex", justifyContent: "center", mt: 4 }}>
        <CircularProgress />
      </Box>
    );

  return (
    <Box sx={{ maxWidth: 600, mx: "auto", textAlign: "center" }}>
      <Typography
        variant="h4"
        gutterBottom
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 1,
          mb: 4,
          color: "#473321", // Your dark brown
        }}
      >
        <SettingsIcon fontSize="large" sx={{ color: "#b97539" }} /> Game
        Controls
      </Typography>

      <Paper
        sx={{
          p: 4,
          mb: 4,
          // Updated colors to match your theme
          bgcolor: gameStatus === "RUNNING" ? "#fef5e7" : "#f5ebe0", // Warm cream vs beige
          border: `3px solid ${
            gameStatus === "RUNNING" ? "#eec45c" : "#d4a574"
          }`, // Gold vs light bronze
        }}
      >
        <Typography variant="h6" gutterBottom sx={{ color: "#473321" }}>
          CURRENT STATUS
        </Typography>
        <Typography
          variant="h2"
          sx={{
            fontWeight: "bold",
            color: gameStatus === "RUNNING" ? "#b97539" : "#8d6e63", // Bronze vs brown
            mb: 3,
          }}
        >
          {gameStatus}
        </Typography>
        {gameStatus === "STOPPED" ? (
          <Button
            variant="contained"
            size="large"
            startIcon={<PlayArrowIcon />}
            disabled={actionLoading}
            onClick={() => handleToggleStatus("RUNNING")}
            sx={{
              py: 1.5,
              px: 4,
              fontSize: "1.2rem",
              bgcolor: "#b97539", // Your bronze
              "&:hover": {
                bgcolor: "#a66832", // Darker bronze
              },
            }}
          >
            START GAME
          </Button>
        ) : (
          <Button
            variant="contained"
            size="large"
            startIcon={<StopIcon />}
            disabled={actionLoading}
            onClick={() => handleToggleStatus("STOPPED")}
            sx={{
              py: 1.5,
              px: 4,
              fontSize: "1.2rem",
              bgcolor: "#8d6e63", // Your brown
              "&:hover": {
                bgcolor: "#6d4c41", // Darker brown
              },
            }}
          >
            STOP GAME
          </Button>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          {gameStatus === "STOPPED"
            ? "OGLs cannot see 'My Journey' or submit quests."
            : "Game is live! OGLs can play."}
        </Typography>
      </Paper>

      <Paper sx={{ p: 3, mb: 4, textAlign: "left" }}>
        <Typography variant="h6" gutterBottom sx={{ color: "#473321" }}>
          Manually Complete for a Group
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Submit a side quest or station completion on behalf of a group. Normal
          stage, prerequisite, and scoring rules still apply.
        </Typography>
        {manualDataError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            Could not load groups and activities: {manualDataError}
          </Alert>
        )}
        {manualError && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {manualError}
          </Alert>
        )}
        {manualSuccess && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {manualSuccess}
          </Alert>
        )}
        {(!manualGroups || !manualStations || !manualSideQuests) &&
        !manualDataError ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
            <CircularProgress size={28} />
          </Box>
        ) : (
          <>
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel id="manual-group-label">Group</InputLabel>
              <Select
                labelId="manual-group-label"
                value={manualGroupId}
                label="Group"
                onChange={(event) => {
                  setManualGroupId(event.target.value);
                  setManualSourceId("");
                  setManualPoints("");
                  setManualNote("");
                  setManualSubmissionUrls([]);
                  setManualError(null);
                  setManualSuccess(null);
                }}
              >
                {(manualGroups || []).map((group) => (
                  <MenuItem key={group.id} value={group.id}>
                    {group.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel id="manual-type-label">Completion Type</InputLabel>
              <Select
                labelId="manual-type-label"
                value={manualType}
                label="Completion Type"
                onChange={(event) => {
                  setManualType(event.target.value as ManualCompletionType);
                  setManualSourceId("");
                  setManualPoints("");
                  setManualNote("");
                  setManualSubmissionUrls([]);
                  setManualError(null);
                  setManualSuccess(null);
                }}
              >
                <MenuItem value="SIDE_QUEST">Side Quest</MenuItem>
                <MenuItem value="MANNED_STATION">Manned Station</MenuItem>
                <MenuItem value="UNMANNED_STATION">Unmanned Station</MenuItem>
              </Select>
            </FormControl>
            <FormControl fullWidth sx={{ mb: 2 }}>
              <InputLabel id="manual-source-label">
                {manualType === "SIDE_QUEST" ? "Side Quest" : "Station"}
              </InputLabel>
              <Select
                labelId="manual-source-label"
                value={manualSourceId}
                label={manualType === "SIDE_QUEST" ? "Side Quest" : "Station"}
                disabled={!manualType || !manualGroupId}
                onChange={(event) => {
                  setManualSourceId(event.target.value);
                  setManualPoints("");
                  setManualNote("");
                  setManualSubmissionUrls([]);
                  setManualError(null);
                  setManualSuccess(null);
                }}
              >
                {manualSources.map((source) => (
                  <MenuItem
                    key={source.id}
                    value={source.id}
                    disabled={
                      manualType === "SIDE_QUEST"
                        ? manualGroups
                            ?.find((group) => group.id === manualGroupId)
                            ?.completedSideQuests?.includes(source.id) ||
                          false
                        : manualGroups
                            ?.find((group) => group.id === manualGroupId)
                            ?.completedStations?.includes(source.id) ||
                          false
                    }
                  >
                    {source.name}
                    {(manualType === "SIDE_QUEST"
                      ? manualGroups
                          ?.find((group) => group.id === manualGroupId)
                          ?.completedSideQuests?.includes(source.id)
                      : manualGroups
                          ?.find((group) => group.id === manualGroupId)
                          ?.completedStations?.includes(source.id)) &&
                      " (Completed)"}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            {selectedManualSource && (
              <>
                {selectedManualDescription && (
                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mb: 2, whiteSpace: "pre-line" }}
                  >
                    {selectedManualDescription}
                  </Typography>
                )}
                {isManualStageOne && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    This submits stage 1 only; it awards no points yet. The
                    group can submit the second stage separately.
                  </Alert>
                )}
                {manualType === "MANNED_STATION" && (
                  <TextField
                    label="Points"
                    type="number"
                    fullWidth
                    required
                    inputProps={{ min: 0 }}
                    value={manualPoints}
                    onChange={(event) => setManualPoints(event.target.value)}
                    helperText="Points awarded for this manned station."
                    sx={{ mb: 2 }}
                  />
                )}
                {manualType === "UNMANNED_STATION" && (
                  <Alert severity="info" sx={{ mb: 2 }}>
                    Configured reward:{" "}
                    {(() => {
                      const station = selectedManualSource as ManualStation;
                      const min = station.minPoints ?? station.points ?? 0;
                      const max = station.maxPoints ?? station.points ?? 0;
                      return min === max
                        ? `${min} points`
                        : `${min}-${max} points`;
                    })()}
                    . The configured station points and area prerequisites
                    determine the award.
                  </Alert>
                )}
                {manualType === "SIDE_QUEST" &&
                  ((selectedManualSource as ManualSideQuest).isSmManaged ? (
                    <TextField
                      label="Points"
                      type="number"
                      fullWidth
                      required
                      inputProps={{ min: 0 }}
                      value={manualPoints}
                      onChange={(event) => setManualPoints(event.target.value)}
                      helperText="Points awarded for this managed side quest."
                      sx={{ mb: 2 }}
                    />
                  ) : (
                    <Alert severity="info" sx={{ mb: 2 }}>
                      Configured reward:{" "}
                      {(selectedManualSource as ManualSideQuest).points} points.
                    </Alert>
                  ))}
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle2" gutterBottom>
                    Upload Proof
                    {manualType === "SIDE_QUEST" &&
                    currentQuestSubmissionType !== "none"
                      ? " (Required)"
                      : " (Optional)"}
                  </Typography>
                  <FileUpload
                    uploadPath={manualUploadPath}
                    onUploadComplete={(url) =>
                      setManualSubmissionUrls((previous) => [...previous, url])
                    }
                  />
                </Box>
                {manualSubmissionUrls.length > 0 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" gutterBottom>
                      Uploaded Files
                    </Typography>
                    {manualSubmissionUrls.map((url, index) => (
                      <Box
                        key={`${url}-${index}`}
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 1,
                          py: 0.5,
                        }}
                      >
                        <Typography
                          variant="body2"
                          component="a"
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          sx={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          File {index + 1}
                        </Typography>
                        <Button
                          size="small"
                          color="error"
                          disabled={manualSubmitting}
                          onClick={() =>
                            setManualSubmissionUrls((previous) =>
                              previous.filter((fileUrl) => fileUrl !== url)
                            )
                          }
                        >
                          Remove
                        </Button>
                      </Box>
                    ))}
                  </Box>
                )}
                <TextField
                  label={
                    manualType === "UNMANNED_STATION"
                      ? "Text Answer / Admin Note"
                      : "Admin Note (Optional)"
                  }
                  fullWidth
                  multiline
                  rows={2}
                  value={manualNote}
                  onChange={(event) => setManualNote(event.target.value)}
                  sx={{ mb: 2 }}
                />
                <Divider sx={{ mb: 2 }} />
                <Button
                  fullWidth
                  variant="contained"
                  disabled={
                    manualSubmitting ||
                    (manualType === "SIDE_QUEST"
                      ? selectedManualGroup?.completedSideQuests?.includes(
                          manualSourceId
                        )
                      : selectedManualGroup?.completedStations?.includes(
                          manualSourceId
                        )) ||
                    false
                  }
                  onClick={handleManualCompletion}
                >
                  {manualSubmitting ? (
                    <CircularProgress size={24} />
                  ) : (
                    "Submit Completion"
                  )}
                </Button>
              </>
            )}
          </>
        )}
      </Paper>

      {/* Danger Zone - Keep red for warning, but soften it */}
      <Box
        sx={{
          mt: 8,
          p: 3,
          border: "2px solid #c62828", // Darker red
          borderRadius: 2,
          backgroundColor: "#ffebee", // Light red background
        }}
      >
        <Typography
          variant="h5"
          gutterBottom
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 1,
            color: "#c62828", // Darker red for warning
          }}
        >
          <WarningIcon /> Danger Zone
        </Typography>

        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" gutterBottom sx={{ color: "#473321" }}>
            Permanently Close Stations
          </Typography>
          <Typography paragraph sx={{ color: "#473321" }}>
            Permanently close every station except those with type
            {" "}<strong>ending_location</strong>. Ending-location stations will
            remain unchanged.
          </Typography>
          <Button
            variant="outlined"
            disabled={actionLoading}
            sx={{
              color: "#c62828",
              borderColor: "#c62828",
              "&:hover": {
                borderColor: "#b71c1c",
                bgcolor: "#ffebee",
              },
            }}
            onClick={() => setCloseStationsOpen(true)}
          >
            CLOSE ALL OTHER STATIONS PERMANENTLY
          </Button>
        </Box>

        {/* Reset Game Section */}
        <Box sx={{ mb: 4 }}>
          <Typography paragraph sx={{ color: "#473321" }}>
            Resetting the game will{" "}
            <strong>
              delete ALL scores, progress, logs, chats, help requests, and
              uploaded submissions
            </strong>
            . It will return all groups to 0 points and 'IDLE' status, reset all
            stations to 'OPEN', and remove files stored under the submissions/
            prefix in Cloud Storage.
          </Typography>
          <Button
            variant="outlined"
            sx={{
              color: "#c62828",
              borderColor: "#c62828",
              "&:hover": {
                borderColor: "#b71c1c",
                bgcolor: "#ffebee",
              },
            }}
            onClick={() => setResetOpen(true)}
          >
            RESET GAME COMPLETELY
          </Button>
        </Box>
      </Box>

      <Dialog
        open={closeStationsOpen}
        onClose={() => !actionLoading && setCloseStationsOpen(false)}
      >
        <DialogTitle sx={{ color: "#c62828" }}>
          Permanently close all other stations?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            This will set every station except ending-location stations to
            CLOSED PERMANENTLY. This action cannot be undone from this screen.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setCloseStationsOpen(false)}
            disabled={actionLoading}
            sx={{ color: "#8d6e63" }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleCloseStations}
            variant="contained"
            disabled={actionLoading}
            sx={{
              bgcolor: "#c62828",
              "&:hover": {
                bgcolor: "#b71c1c",
              },
            }}
          >
            {actionLoading ? (
              <CircularProgress size={24} />
            ) : (
              "CONFIRM PERMANENT CLOSURE"
            )}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dialog - keep mostly the same but update button colors */}
      <Dialog open={resetOpen} onClose={() => setResetOpen(false)}>
        <DialogTitle
          sx={{
            color: "#c62828",
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <WarningIcon /> RESET EVERYTHING?
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2, fontWeight: "bold" }}>
            This action cannot be undone. It will also delete all user-uploaded
            submission files from Cloud Storage.
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            variant="outlined"
            placeholder="Type RESET to confirm"
            value={resetConfirm}
            onChange={(e) => setResetConfirm(e.target.value)}
            sx={{
              "& .MuiOutlinedInput-root": {
                "&:hover fieldset": {
                  borderColor: "#b97539",
                },
                "&.Mui-focused fieldset": {
                  borderColor: "#b97539",
                },
              },
            }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            onClick={() => setResetOpen(false)}
            disabled={actionLoading}
            sx={{ color: "#8d6e63" }}
          >
            Cancel
          </Button>
          <Button
            onClick={handleResetGame}
            variant="contained"
            disabled={actionLoading || resetConfirm !== "RESET"}
            sx={{
              bgcolor: "#c62828",
              "&:hover": {
                bgcolor: "#b71c1c",
              },
            }}
          >
            {actionLoading ? (
              <CircularProgress size={24} />
            ) : (
              "I UNDERSTAND, RESET ALL"
            )}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
