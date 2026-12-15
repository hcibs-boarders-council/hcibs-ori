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
} from "@mui/material";
import { collection, doc, getDocs, onSnapshot } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "../firebase";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import StopIcon from "@mui/icons-material/Stop";
import WarningIcon from "@mui/icons-material/Warning";
import SettingsIcon from "@mui/icons-material/Settings";

export const AdminGameControls: FC = () => {
  const [gameStatus, setGameStatus] = useState<"RUNNING" | "STOPPED" | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirm, setResetConfirm] = useState("");
  const [closeStationsOpen, setCloseStationsOpen] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, "game", "config"), (docSnap) => {
      if (docSnap.exists()) setGameStatus(docSnap.data().status);
      else setGameStatus("STOPPED");
      setLoading(false);
    });
    return () => unsub();
  }, []);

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
