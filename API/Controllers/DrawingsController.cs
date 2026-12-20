using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;

namespace API.Controllers;

[ApiController]
[Route("[controller]")]
public class DrawingsController : ControllerBase
{
    // All controller instances in this API process share the same JSON file.
    // Keep each read / modify / replace operation inside one critical section.
    private static readonly object FileGate = new();
    private static readonly string FilePath = Path.Combine("Json", "Drawings.json");

    private static List<Drawing> ReadDrawings()
    {
        if (!System.IO.File.Exists(FilePath))
        {
            var empty = new List<Drawing>();
            WriteDrawings(empty);
            return empty;
        }

        // Never replace an unreadable file with a new empty list.
        return JsonConvert.DeserializeObject<List<Drawing>>(System.IO.File.ReadAllText(FilePath))
            ?? throw new InvalidDataException("The drawing file must contain an array.");
    }

    private static void WriteDrawings(List<Drawing> drawings)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(FilePath)!);
        var temporary = FilePath + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            System.IO.File.WriteAllText(temporary, JsonConvert.SerializeObject(drawings));
            System.IO.File.Move(temporary, FilePath, overwrite: true);
        }
        finally
        {
            System.IO.File.Delete(temporary);
        }
    }

    [HttpGet("getall")]
    public IActionResult GetAll()
    {
        lock (FileGate) return Ok(ReadDrawings());
    }

    [HttpGet("getbyid/{id}")]
    public IActionResult GetById(int id)
    {
        // Existing clients expect a collection, including for an unknown ID.
        lock (FileGate) return Ok(ReadDrawings().Where(d => d.Id == id).ToList());
    }

    [HttpPost("create")]
    public IActionResult Create(Drawing drawing)
    {
        if (drawing == null) return BadRequest();
        lock (FileGate)
        {
            var drawings = ReadDrawings();
            drawing.Id = checked(drawings.Select(d => d.Id).DefaultIfEmpty(0).Max() + 1);
            drawings.Add(drawing);
            WriteDrawings(drawings);
            return Ok(drawing);
        }
    }

    [HttpPut("update")]
    public IActionResult Update(Drawing drawing)
    {
        if (drawing == null) return BadRequest();
        lock (FileGate)
        {
            var drawings = ReadDrawings();
            var index = drawings.FindIndex(d => d.Id == drawing.Id);
            if (index < 0) return BadRequest();
            drawings[index] = drawing;
            WriteDrawings(drawings);
            return Ok(drawing);
        }
    }

    [HttpDelete("delete/{id}")]
    public IActionResult Delete(int id)
    {
        lock (FileGate)
        {
            var drawings = ReadDrawings();
            if (drawings.RemoveAll(d => d.Id == id) > 0) WriteDrawings(drawings);
            return Ok();
        }
    }
}
